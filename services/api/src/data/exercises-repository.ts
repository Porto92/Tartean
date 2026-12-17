import { GetCommand, PutCommand, QueryCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Exercise } from "@tartean/domain";
import { exerciseKey, exerciseZoneIndex, tenantPk } from "./keys.js";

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

  async list(tenantId: string, limit = 50, cursor?: Record<string, unknown>) {
    const res = await this.db.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: { ":pk": tenantPk(tenantId), ":sk": "EXERCISE#" },
        Limit: limit,
        ExclusiveStartKey: cursor,
      }),
    );
    return {
      items: (res.Items ?? []).map((i) => Exercise.parse(i)),
      cursor: res.LastEvaluatedKey,
    };
  }
}
