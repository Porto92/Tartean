import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

/**
 * Cliente de DynamoDB. En local, AWS_ENDPOINT_URL apunta al AWS Emulator
 * y el SDK lo usa sin cambiar código.
 */
export function createDocumentClient(): DynamoDBDocumentClient {
  const client = new DynamoDBClient({});
  return DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
  });
}

export function tableName(): string {
  const name = process.env.TARTEAN_TABLE;
  if (!name) throw new Error("Falta la variable de entorno TARTEAN_TABLE");
  return name;
}
