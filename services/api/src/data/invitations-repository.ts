import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { GetCommand, PutCommand, QueryCommand, UpdateCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Invitation } from "@tartean/domain";
import { invitationKey, invitationPatientIndex } from "./keys.js";

export class InvitationNotPendingError extends Error {}

/** Item de DynamoDB de una invitación (lo usa también el alta atómica de paciente + invitación). */
export function invitationItem(invitation: Invitation) {
  const item = Invitation.parse(invitation);
  return {
    ...invitationKey(item.tenantId, item.invitationId),
    ...invitationPatientIndex(item.tenantId, item.patientId, item.invitationId),
    entity: "Invitation",
    ...item,
  };
}

export interface InvitationsStore {
  create(invitation: Invitation): Promise<void>;
  get(tenantId: string, invitationId: string): Promise<Invitation | undefined>;
  /** Marca como usada solo si sigue pendiente (evita que dos peticiones a la vez la usen). */
  markUsed(tenantId: string, invitationId: string, usedAt: string): Promise<void>;
  /** Deshace markUsed si la creación de la cuenta falló. */
  release(tenantId: string, invitationId: string): Promise<void>;
  /** Revoca las invitaciones pendientes del paciente, salvo `exceptId`. Devuelve cuántas revocó. */
  revokePendingForPatient(tenantId: string, patientId: string, exceptId?: string): Promise<number>;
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
        Item: invitationItem(item),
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

  async revokePendingForPatient(tenantId: string, patientId: string, exceptId?: string): Promise<number> {
    const { GSI1PK } = invitationPatientIndex(tenantId, patientId, "x");
    let revoked = 0;
    let cursor: Record<string, unknown> | undefined;
    do {
      const res = await this.db.send(
        new QueryCommand({
          TableName: this.table,
          IndexName: "GSI1",
          KeyConditionExpression: "GSI1PK = :pk",
          FilterExpression: "#s = :pending",
          ExpressionAttributeNames: { "#s": "status" },
          ExpressionAttributeValues: { ":pk": GSI1PK, ":pending": "pendiente" },
          ExclusiveStartKey: cursor,
        }),
      );
      for (const raw of res.Items ?? []) {
        const id = String(raw.invitationId);
        if (id === exceptId) continue;
        try {
          await this.db.send(
            new UpdateCommand({
              TableName: this.table,
              Key: invitationKey(tenantId, id),
              UpdateExpression: "SET #s = :revoked",
              ConditionExpression: "#s = :pending",
              ExpressionAttributeNames: { "#s": "status" },
              ExpressionAttributeValues: { ":revoked": "revocada", ":pending": "pendiente" },
            }),
          );
          revoked++;
        } catch (err) {
          // Usada o revocada entre la consulta y la escritura: no hay nada que revocar.
          if (!(err instanceof ConditionalCheckFailedException)) throw err;
        }
      }
      cursor = res.LastEvaluatedKey;
    } while (cursor);
    return revoked;
  }
}
