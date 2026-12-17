import { GetCommand, PutCommand, QueryCommand, UpdateCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { Exercise, ExerciseMedia } from "@tartean/domain";
import { exerciseKey, exerciseZoneIndex, exerciseZonePk, tenantPk } from "./keys.js";

/** Máximo de medios por ejercicio. */
export const MAX_MEDIA_PER_EXERCISE = 10;

export interface ListExercisesOptions {
  limit?: number;
  cursor?: Record<string, unknown>;
  /** Zona corporal: se consulta por GSI1. */
  zone?: string;
  /** Búsqueda simple por título, en memoria sobre la página devuelta. */
  q?: string;
  includeArchived?: boolean;
}

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export const matchesTitle = (title: string, q: string) => fold(title).includes(fold(q.trim()));

/**
 * Único punto de acceso a los ejercicios. Ningún handler habla con DynamoDB directamente:
 * si algún día se migra a Aurora, solo cambia esta capa.
 */
export class ExercisesRepository {
  constructor(
    private readonly db: DynamoDBDocumentClient,
    private readonly table: string,
  ) {}

  async create(exercise: Exercise): Promise<void> {
    const item = Exercise.parse(exercise);
    await this.db.send(
      new PutCommand({
        TableName: this.table,
        Item: {
          ...exerciseKey(item.tenantId, item.exerciseId),
          ...exerciseZoneIndex(item.tenantId, item.bodyZone, item.exerciseId),
          entity: "Exercise",
          ...item,
        },
        ConditionExpression: "attribute_not_exists(PK)",
      }),
    );
  }

  async get(tenantId: string, exerciseId: string): Promise<Exercise | undefined> {
    const res = await this.db.send(
      new GetCommand({ TableName: this.table, Key: exerciseKey(tenantId, exerciseId) }),
    );
    return res.Item ? Exercise.parse(res.Item) : undefined;
  }

  /** Reemplaza un ejercicio existente (también reescribe el índice por zona si cambió). Devuelve false si no existe. */
  async update(exercise: Exercise): Promise<boolean> {
    const item = Exercise.parse(exercise);
    try {
      await this.db.send(
        new PutCommand({
          TableName: this.table,
          Item: {
            ...exerciseKey(item.tenantId, item.exerciseId),
            ...exerciseZoneIndex(item.tenantId, item.bodyZone, item.exerciseId),
            entity: "Exercise",
            ...item,
          },
          ConditionExpression: "attribute_exists(PK)",
        }),
      );
      return true;
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) return false;
      throw e;
    }
  }

  /** Marca el ejercicio como archivado; nunca lo borra. Idempotente. Devuelve undefined si no existe. */
  async archive(tenantId: string, exerciseId: string, now: string): Promise<Exercise | undefined> {
    try {
      const res = await this.db.send(
        new UpdateCommand({
          TableName: this.table,
          Key: exerciseKey(tenantId, exerciseId),
          UpdateExpression: "SET archived = :t, updatedAt = :now",
          ConditionExpression: "attribute_exists(PK)",
          ExpressionAttributeValues: { ":t": true, ":now": now },
          ReturnValues: "ALL_NEW",
        }),
      );
      return Exercise.parse(res.Attributes);
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) return undefined;
      throw e;
    }
  }

  /**
   * Añade un medio al final de `media` con escritura condicional (el ejercicio debe existir y no estar lleno).
   * Nunca reemplaza la lista: dos confirmaciones simultáneas se suman, no se pisan.
   * Devuelve "not_found" si el ejercicio no existe en ese tenant y "full" si ya tiene el máximo de medios.
   */
  async addMedia(
    tenantId: string,
    exerciseId: string,
    media: ExerciseMedia,
    now: string,
  ): Promise<{ status: "ok"; exercise: Exercise } | { status: "not_found" } | { status: "full" }> {
    const item = ExerciseMedia.parse(media);
    try {
      const res = await this.db.send(
        new UpdateCommand({
          TableName: this.table,
          Key: exerciseKey(tenantId, exerciseId),
          UpdateExpression: "SET media = list_append(if_not_exists(media, :empty), :m), updatedAt = :now",
          ConditionExpression: "attribute_exists(PK) AND (attribute_not_exists(media) OR size(media) < :max)",
          ExpressionAttributeValues: { ":empty": [], ":m": [item], ":now": now, ":max": MAX_MEDIA_PER_EXERCISE },
          ReturnValues: "ALL_NEW",
          ReturnValuesOnConditionCheckFailure: "ALL_OLD",
        }),
      );
      return { status: "ok", exercise: Exercise.parse(res.Attributes) };
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) return e.Item ? { status: "full" } : { status: "not_found" };
      throw e;
    }
  }

  async list(tenantId: string, options: ListExercisesOptions = {}) {
    const { limit = 50, cursor, zone, q, includeArchived = false } = options;
    const archivedFilter = includeArchived
      ? {}
      : {
          FilterExpression: "attribute_not_exists(archived) OR archived = :no",
        };
    const base = {
      TableName: this.table,
      Limit: limit,
      ExclusiveStartKey: cursor,
      ...archivedFilter,
    };
    const noValue = includeArchived ? {} : { ":no": false };

    const res = await this.db.send(
      new QueryCommand(
        zone
          ? {
              ...base,
              IndexName: "GSI1",
              KeyConditionExpression: "GSI1PK = :pk",
              ExpressionAttributeValues: { ":pk": exerciseZonePk(tenantId, zone), ...noValue },
            }
          : {
              ...base,
              KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
              ExpressionAttributeValues: { ":pk": tenantPk(tenantId), ":sk": "EXERCISE#", ...noValue },
            },
      ),
    );
    let items = (res.Items ?? []).map((i) => Exercise.parse(i));
    if (q?.trim()) items = items.filter((e) => matchesTitle(e.title, q));
    return { items, cursor: res.LastEvaluatedKey };
  }
}
