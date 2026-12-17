import { GetCommand, TransactWriteCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Professional, Tenant } from "@tartean/domain";
import { professionalKey, tenantMetaKey } from "./keys.js";

export class TenantsRepository {
  constructor(
    private readonly db: DynamoDBDocumentClient,
    private readonly table: string,
  ) {}

  /** Crea el tenant y su primer profesional en una sola transacción. */
  async createWithFirstProfessional(tenant: Tenant, professional: Professional): Promise<void> {
    const t = Tenant.parse(tenant);
    const p = Professional.parse(professional);
    if (p.tenantId !== t.tenantId) throw new Error("El profesional debe pertenecer al tenant que se crea");
    await this.db.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: this.table,
              Item: { ...tenantMetaKey(t.tenantId), entity: "Tenant", ...t },
              ConditionExpression: "attribute_not_exists(PK)",
            },
          },
          {
            Put: {
              TableName: this.table,
              Item: { ...professionalKey(p.tenantId, p.professionalId), entity: "Professional", ...p },
              ConditionExpression: "attribute_not_exists(PK)",
            },
          },
        ],
      }),
    );
  }

  async getTenant(tenantId: string): Promise<Tenant | undefined> {
    const res = await this.db.send(new GetCommand({ TableName: this.table, Key: tenantMetaKey(tenantId) }));
    return res.Item ? Tenant.parse(res.Item) : undefined;
  }

  async getProfessional(tenantId: string, professionalId: string): Promise<Professional | undefined> {
    const res = await this.db.send(
      new GetCommand({ TableName: this.table, Key: professionalKey(tenantId, professionalId) }),
    );
    return res.Item ? Professional.parse(res.Item) : undefined;
  }
}
