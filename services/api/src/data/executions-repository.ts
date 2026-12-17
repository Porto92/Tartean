import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { GetCommand, QueryCommand, TransactWriteCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Execution } from "@tartean/domain";
import { executionRequestKey, feedbackKey, feedbackSkAt, patientPk } from "./keys.js";

export interface ExecutionsStore {
  /**
   * Guarda el registro si su clientRequestId no se ha usado antes.
   * Si ya se usó (reintento), no escribe nada y devuelve el registro original.
   */
  record(execution: Execution): Promise<{ status: "created" | "duplicate"; execution: Execution }>;
  /** Registros con recordedAt en [from, to). Instantes ISO UTC. */
  listBetween(tenantId: string, patientId: string, from: string, to: string): Promise<Execution[]>;
}

/** Registros de ejecución y feedback. Inmutables: no hay actualización ni borrado. */
export class ExecutionsRepository implements ExecutionsStore {
  constructor(
    private readonly db: DynamoDBDocumentClient,
    private readonly table: string,
  ) {}

  async record(execution: Execution) {
    const e = Execution.parse(execution);
    const reqKey = executionRequestKey(e.tenantId, e.patientId, e.clientRequestId);
    try {
      await this.db.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.table,
                Item: { ...reqKey, entity: "ExecutionRequest", feedbackId: e.feedbackId, recordedAt: e.recordedAt },
                ConditionExpression: "attribute_not_exists(PK)",
              },
            },
            {
              Put: {
                TableName: this.table,
                Item: { ...feedbackKey(e.tenantId, e.patientId, e.recordedAt, e.feedbackId), entity: "Execution", ...e },
                ConditionExpression: "attribute_not_exists(PK)",
              },
            },
          ],
        }),
      );
      return { status: "created" as const, execution: e };
    } catch (err) {
      if (!(err instanceof TransactionCanceledException)) throw err;
      // Reintento del mismo clientRequestId: se devuelve lo que ya se guardó.
      const marker = await this.db.send(new GetCommand({ TableName: this.table, Key: reqKey }));
      if (!marker.Item) throw err;
      const original = await this.db.send(
        new GetCommand({
          TableName: this.table,
          Key: feedbackKey(e.tenantId, e.patientId, String(marker.Item.recordedAt), String(marker.Item.feedbackId)),
        }),
      );
      if (!original.Item) throw err;
      return { status: "duplicate" as const, execution: Execution.parse(original.Item) };
    }
  }

  async listBetween(tenantId: string, patientId: string, from: string, to: string): Promise<Execution[]> {
    const items: Execution[] = [];
    let cursor: Record<string, unknown> | undefined;
    do {
      const res = await this.db.send(
        new QueryCommand({
          TableName: this.table,
          // to es exclusivo: "FEEDBACK#<to>" ordena antes que cualquier registro de ese mismo instante con id.
          KeyConditionExpression: "PK = :pk AND SK BETWEEN :from AND :to",
          ExpressionAttributeValues: { ":pk": patientPk(tenantId, patientId), ":from": feedbackSkAt(from), ":to": feedbackSkAt(to) },
          ExclusiveStartKey: cursor,
        }),
      );
      items.push(...(res.Items ?? []).map((i) => Execution.parse(i)).filter((x) => x.recordedAt < to));
      cursor = res.LastEvaluatedKey;
    } while (cursor);
    return items;
  }
}
