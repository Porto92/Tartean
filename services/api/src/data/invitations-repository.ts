import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { GetCommand, PutCommand, UpdateCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Invitation } from "@tartean/domain";
import { invitationKey } from "./keys.js";

export class InvitationNotPendingError extends Error {}

export interface InvitationsStore {
  create(invitation: Invitation): Promise<void>;
  get(tenantId: string, invitationId: string): Promise<Invitation | undefined>;
  /** Marca como usada solo si sigue pendiente (evita que dos peticiones a la vez la usen). */
  markUsed(tenantId: string, invitationId: string, usedAt: string): Promise<void>;
  /** Deshace markUsed si la creación de la cuenta falló. */
  release(tenantId: string, invitationId: string): Promise<void>;
}

export class InvitationsRepository implements InvitationsStore {
  constructor(
    private readonly db: DynamoDBDocumentClient,
    private readonly table: string,
  ) {}

  async create(invitation: Invitation): Promise<void> {
    const item = Invitation.parse(invitation);
    await this.db.send(
      new PutCommand({
        TableName: this.table,
        Item: { ...invitationKey(item.tenantId, item.invitationId), entity: "Invitation", ...item },
        ConditionExpression: "attribute_not_exists(PK)",
      }),
    );
  }

  async get(tenantId: string, invitationId: string): Promise<Invitation | undefined> {
    const res = await this.db.send(
      new GetCommand({ TableName: this.table, Key: invitationKey(tenantId, invitationId) }),
    );
    return res.Item ? Invitation.parse(res.Item) : undefined;
  }

  async markUsed(tenantId: string, invitationId: string, usedAt: string): Promise<void> {
    try {
      await this.db.send(
        new UpdateCommand({
          TableName: this.table,
          Key: invitationKey(tenantId, invitationId),
          UpdateExpression: "SET #s = :used, usedAt = :at",
          ConditionExpression: "#s = :pending",
          ExpressionAttributeNames: { "#s": "status" },
          ExpressionAttributeValues: { ":used": "usada", ":pending": "pendiente", ":at": usedAt },
        }),
      );
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) throw new InvitationNotPendingError();
      throw err;
    }
  }

  async release(tenantId: string, invitationId: string): Promise<void> {
    await this.db.send(
      new UpdateCommand({
        TableName: this.table,
        Key: invitationKey(tenantId, invitationId),
        UpdateExpression: "SET #s = :pending REMOVE usedAt",
        ConditionExpression: "#s = :used",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: { ":used": "usada", ":pending": "pendiente" },
      }),
    );
  }
}
