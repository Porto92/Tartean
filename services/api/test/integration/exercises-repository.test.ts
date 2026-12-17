import { beforeAll, describe, expect, it } from "vitest";
import { CreateTableCommand, DynamoDBClient, ResourceInUseException } from "@aws-sdk/client-dynamodb";
import { newId } from "@tartean/domain";
import { createDocumentClient } from "../../src/data/client.js";
import { ExercisesRepository } from "../../src/data/exercises-repository.js";

/**
 * Se ejecuta contra AWS Emulator (ver docs/desarrollo-local.md).
 * Sin AWS_ENDPOINT_URL se salta: nunca toca una cuenta real de AWS.
 */
const endpoint = process.env.AWS_ENDPOINT_URL;
const table = process.env.TARTEAN_TABLE ?? "tartean-local";

describe.skipIf(!endpoint)("ExercisesRepository (emulador)", () => {
  const repo = new ExercisesRepository(createDocumentClient(), table);

  beforeAll(async () => {
    try {
      await new DynamoDBClient({}).send(
        new CreateTableCommand({
          TableName: table,
          BillingMode: "PAY_PER_REQUEST",
          AttributeDefinitions: [
            { AttributeName: "PK", AttributeType: "S" },
            { AttributeName: "SK", AttributeType: "S" },
            { AttributeName: "GSI1PK", AttributeType: "S" },
            { AttributeName: "GSI1SK", AttributeType: "S" },
          ],
          KeySchema: [
            { AttributeName: "PK", KeyType: "HASH" },
            { AttributeName: "SK", KeyType: "RANGE" },
          ],
          GlobalSecondaryIndexes: [
            {
              IndexName: "GSI1",
              KeySchema: [
                { AttributeName: "GSI1PK", KeyType: "HASH" },
                { AttributeName: "GSI1SK", KeyType: "RANGE" },
              ],
              Projection: { ProjectionType: "ALL" },
            },
          ],
        }),
      );
    } catch (e) {
      if (!(e instanceof ResourceInUseException)) throw e;
    }
  });

  const exercise = (tenantId: string) => {
    const now = new Date().toISOString();
    return {
      tenantId,
      exerciseId: newId("exe"),
      title: "Rotación externa con banda",
      bodyZone: "Hombro",
      difficulty: "media" as const,
      steps: ["Siéntate con la espalda recta.", "Gira el antebrazo hacia fuera contra la banda."],
      commonMistakes: [],
      materials: ["banda_elastica" as const, "silla" as const],
      media: [],
      feedbackFields: [],
      createdBy: newId("pro"),
      createdAt: now,
      updatedAt: now,
    };
  };

  it("guarda y recupera un ejercicio", async () => {
    const tenant = newId("ten");
    const e = exercise(tenant);
    await repo.create(e);
    expect(await repo.get(tenant, e.exerciseId)).toMatchObject({ title: e.title });
  });

  it("un tenant no ve los ejercicios de otro", async () => {
    const a = newId("ten");
    const b = newId("ten");
    await repo.create(exercise(a));
    const { items } = await repo.list(b);
    expect(items).toHaveLength(0);
  });
});
