import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { GetCommand, PutCommand, QueryCommand, TransactWriteCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Plan, PlanTemplate } from "@tartean/domain";
import { currentPlanKey, planKey, planTemplateKey, planVersionsPrefix, PLAN_TEMPLATE_PREFIX, patientPk, tenantPk } from "./keys.js";

/** La versión vigente cambió mientras el profesional editaba: hay que recargar y volver a aplicar sus cambios. */
export class PlanVersionConflictError extends Error {}

export interface CurrentPlanPointer {
  planId: string;
  version: number;
}

export interface PlansStore {
  /** Crea la versión 1 de una pauta nueva y la hace vigente (sustituye a la anterior, que se conserva). */
  createPlan(plan: Plan): Promise<void>;
  /** Añade la versión `plan.version` solo si la vigente es exactamente la anterior. */
  addVersion(plan: Plan): Promise<void>;
  getCurrentPointer(tenantId: string, patientId: string): Promise<CurrentPlanPointer | undefined>;
  getVersion(tenantId: string, patientId: string, planId: string, version: number): Promise<Plan | undefined>;
  listVersions(tenantId: string, patientId: string, planId: string): Promise<Plan[]>;
  createTemplate(template: PlanTemplate): Promise<void>;
  getTemplate(tenantId: string, templateId: string): Promise<PlanTemplate | undefined>;
  listTemplates(tenantId: string): Promise<PlanTemplate[]>;
}

/**
 * Las versiones de una pauta son inmutables (historia clínica): nunca se sobrescriben.
 * Un puntero `PLAN_CURRENT` por paciente indica la vigente y se mueve en la misma transacción
 * que escribe la versión nueva, con condición sobre la versión anterior (concurrencia optimista).
 */
export class PlansRepository implements PlansStore {
  constructor(
    private readonly db: DynamoDBDocumentClient,
    private readonly table: string,
  ) {}

  async createPlan(plan: Plan): Promise<void> {
    const p = Plan.parse(plan);
    if (p.version !== 1) throw new Error("Una pauta nueva empieza en la versión 1");
    await this.db.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: this.table,
              Item: { ...planKey(p.tenantId, p.patientId, p.planId, 1), entity: "Plan", ...p },
              ConditionExpression: "attribute_not_exists(PK)",
            },
          },
          {
            Put: {
              TableName: this.table,
              Item: { ...currentPlanKey(p.tenantId, p.patientId), entity: "CurrentPlan", planId: p.planId, version: 1, updatedAt: p.createdAt },
            },
          },
        ],
      }),
    );
  }

  async addVersion(plan: Plan): Promise<void> {
    const p = Plan.parse(plan);
    if (p.version < 2) throw new Error("Las versiones nuevas empiezan en la 2");
    try {
      await this.db.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.table,
                Item: { ...planKey(p.tenantId, p.patientId, p.planId, p.version), entity: "Plan", ...p },
                ConditionExpression: "attribute_not_exists(PK)",
              },
            },
            {
              Update: {
                TableName: this.table,
                Key: currentPlanKey(p.tenantId, p.patientId),
                UpdateExpression: "SET version = :v, updatedAt = :at",
                ConditionExpression: "planId = :p AND version = :prev",
                ExpressionAttributeValues: { ":v": p.version, ":prev": p.version - 1, ":p": p.planId, ":at": p.createdAt },
              },
            },
          ],
        }),
      );
    } catch (err) {
      if (err instanceof TransactionCanceledException) throw new PlanVersionConflictError();
      throw err;
    }
  }

  async getCurrentPointer(tenantId: string, patientId: string): Promise<CurrentPlanPointer | undefined> {
    const res = await this.db.send(new GetCommand({ TableName: this.table, Key: currentPlanKey(tenantId, patientId) }));
    if (!res.Item) return undefined;
    return { planId: String(res.Item.planId), version: Number(res.Item.version) };
  }

  async getVersion(tenantId: string, patientId: string, planId: string, version: number): Promise<Plan | undefined> {
    const res = await this.db.send(new GetCommand({ TableName: this.table, Key: planKey(tenantId, patientId, planId, version) }));
    return res.Item ? Plan.parse(res.Item) : undefined;
  }

  async listVersions(tenantId: string, patientId: string, planId: string): Promise<Plan[]> {
    const items: Plan[] = [];
    let cursor: Record<string, unknown> | undefined;
    do {
      const res = await this.db.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
          ExpressionAttributeValues: { ":pk": patientPk(tenantId, patientId), ":sk": planVersionsPrefix(planId) },
          ExclusiveStartKey: cursor,
        }),
      );
      items.push(...(res.Items ?? []).map((i) => Plan.parse(i)));
      cursor = res.LastEvaluatedKey;
    } while (cursor);
    return items;
  }

  async createTemplate(template: PlanTemplate): Promise<void> {
    const t = PlanTemplate.parse(template);
    await this.db.send(
      new PutCommand({
        TableName: this.table,
        Item: { ...planTemplateKey(t.tenantId, t.templateId), entity: "PlanTemplate", ...t },
        ConditionExpression: "attribute_not_exists(PK)",
      }),
    );
  }

  async getTemplate(tenantId: string, templateId: string): Promise<PlanTemplate | undefined> {
    const res = await this.db.send(new GetCommand({ TableName: this.table, Key: planTemplateKey(tenantId, templateId) }));
    return res.Item ? PlanTemplate.parse(res.Item) : undefined;
  }

  async listTemplates(tenantId: string): Promise<PlanTemplate[]> {
    const res = await this.db.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: { ":pk": tenantPk(tenantId), ":sk": PLAN_TEMPLATE_PREFIX },
      }),
    );
    return (res.Items ?? []).map((i) => PlanTemplate.parse(i));
  }
}
