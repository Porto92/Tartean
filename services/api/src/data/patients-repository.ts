import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Patient, type Invitation, type PatientStatus } from "@tartean/domain";
import { invitationItem } from "./invitations-repository.js";
import { patientKey, tenantPk } from "./keys.js";

export interface ListPatientsOptions {
  limit?: number;
  status?: PatientStatus;
  /** Id del último paciente de la página anterior. La clave completa se reconstruye con el tenant del token. */
  after?: string;
}

export interface PatientsStore {
  create(patient: Patient): Promise<void>;
  /** Alta del paciente y su primera invitación en una sola transacción: o las dos, o ninguna. */
  createWithInvitation(patient: Patient, invitation: Invitation): Promise<void>;
  get(tenantId: string, patientId: string): Promise<Patient | undefined>;
  list(tenantId: string, opts?: ListPatientsOptions): Promise<{ items: Patient[]; lastPatientId?: string }>;
  updateContact(tenantId: string, patientId: string, changes: { name?: string; email?: string; birthYear?: number }): Promise<Patient | undefined>;
  /** Pasa a "alta". Nunca borra: la historia clínica se conserva. Idempotente. */
  discharge(tenantId: string, patientId: string, at?: string): Promise<Patient | undefined>;
  /** invitado -> activo. Devuelve false si el paciente no existe o no estaba invitado. */
  activate(tenantId: string, patientId: string): Promise<boolean>;
}

/** Único punto de acceso a los pacientes. No hay método de borrado a propósito. */
export class PatientsRepository implements PatientsStore {
  constructor(
    private readonly db: DynamoDBDocumentClient,
    private readonly table: string,
  ) {}

  async create(patient: Patient): Promise<void> {
    const item = Patient.parse(patient);
    await this.db.send(
      new PutCommand({
        TableName: this.table,
        Item: { ...patientKey(item.tenantId, item.patientId), entity: "Patient", ...item },
        ConditionExpression: "attribute_not_exists(PK)",
      }),
    );
  }

  async createWithInvitation(patient: Patient, invitation: Invitation): Promise<void> {
    const item = Patient.parse(patient);
    if (invitation.tenantId !== item.tenantId || invitation.patientId !== item.patientId) {
      throw new Error("La invitación debe ser del mismo paciente y tenant");
    }
    await this.db.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: this.table,
              Item: { ...patientKey(item.tenantId, item.patientId), entity: "Patient", ...item },
              ConditionExpression: "attribute_not_exists(PK)",
            },
          },
          { Put: { TableName: this.table, Item: invitationItem(invitation), ConditionExpression: "attribute_not_exists(PK)" } },
        ],
      }),
    );
  }

  async get(tenantId: string, patientId: string): Promise<Patient | undefined> {
    const res = await this.db.send(new GetCommand({ TableName: this.table, Key: patientKey(tenantId, patientId) }));
    return res.Item ? Patient.parse(res.Item) : undefined;
  }

  async list(tenantId: string, opts: ListPatientsOptions = {}) {
    const limit = opts.limit ?? 50;
    const items: Patient[] = [];
    let startKey: Record<string, unknown> | undefined = opts.after ? patientKey(tenantId, opts.after) : undefined;
    let lastPatientId: string | undefined;
    // El filtro por estado se aplica después de leer, así que una página de DynamoDB puede venir corta: se sigue hasta llenar.
    do {
      const res = await this.db.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
          FilterExpression: opts.status ? "#s = :status" : undefined,
          ExpressionAttributeNames: opts.status ? { "#s": "status" } : undefined,
          ExpressionAttributeValues: { ":pk": tenantPk(tenantId), ":sk": "PATIENT#", ...(opts.status ? { ":status": opts.status } : {}) },
          ExclusiveStartKey: startKey,
          Limit: opts.status ? 100 : limit,
        }),
      );
      for (const raw of res.Items ?? []) {
        if (items.length === limit) break;
        items.push(Patient.parse(raw));
      }
      startKey = res.LastEvaluatedKey;
      if (items.length === limit) {
        // Hay más páginas si DynamoDB tiene más claves o si descartamos elementos de esta.
        const more = startKey !== undefined || (res.Items?.length ?? 0) > items.length;
        lastPatientId = more ? items[items.length - 1]!.patientId : undefined;
        break;
      }
    } while (startKey);
    // Si el último elemento no fue el último leído, el cursor sigue desde el último devuelto (nunca se salta ninguno).
    return { items, lastPatientId };
  }

  async updateContact(tenantId: string, patientId: string, changes: { name?: string; email?: string; birthYear?: number }) {
    const sets: string[] = [];
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(changes)) {
      if (v === undefined) continue;
      sets.push(`#${k} = :${k}`);
      names[`#${k}`] = k;
      values[`:${k}`] = v;
    }
    if (sets.length === 0) return this.get(tenantId, patientId);
    return this.update(tenantId, patientId, `SET ${sets.join(", ")}`, "attribute_exists(PK)", names, values);
  }

  async discharge(tenantId: string, patientId: string, at: string = new Date().toISOString()) {
    // if_not_exists: dar de alta dos veces no cambia la fecha original.
    return this.update(
      tenantId,
      patientId,
      "SET #status = :alta, dischargedAt = if_not_exists(dischargedAt, :at)",
      "attribute_exists(PK)",
      { "#status": "status" },
      { ":alta": "alta", ":at": at },
    );
  }

  async activate(tenantId: string, patientId: string): Promise<boolean> {
    const res = await this.update(tenantId, patientId, "SET #status = :activo", "#status = :invitado", { "#status": "status" }, { ":activo": "activo", ":invitado": "invitado" });
    return res !== undefined;
  }

  private async update(
    tenantId: string,
    patientId: string,
    expression: string,
    condition: string,
    names: Record<string, string>,
    values: Record<string, unknown>,
  ): Promise<Patient | undefined> {
    try {
      const res = await this.db.send(
        new UpdateCommand({
          TableName: this.table,
          Key: patientKey(tenantId, patientId),
          UpdateExpression: expression,
          ConditionExpression: condition,
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
          ReturnValues: "ALL_NEW",
        }),
      );
      return Patient.parse(res.Attributes);
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) return undefined;
      throw e;
    }
  }
}
