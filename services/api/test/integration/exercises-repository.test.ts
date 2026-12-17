import { beforeAll, describe, expect, it } from "vitest";
import { CreateTableCommand, DynamoDBClient, ResourceInUseException } from "@aws-sdk/client-dynamodb";
import { CATALOG_TENANT_ID, newId } from "@tartean/domain";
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
      archived: false,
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

  it("filtra por zona usando GSI1 y no mezcla zonas ni tenants", async () => {
    const a = newId("ten");
    const b = newId("ten");
    const hombro = { ...exercise(a), bodyZone: "Hombro" };
    const cadera = { ...exercise(a), bodyZone: "Cadera", title: "Puente de glúteo" };
    await repo.create(hombro);
    await repo.create(cadera);
    await repo.create({ ...exercise(b), bodyZone: "Hombro" });
    const { items } = await repo.list(a, { zone: "hombro" });
    expect(items.map((e) => e.exerciseId)).toEqual([hombro.exerciseId]);
    expect((await repo.list(newId("ten"), { zone: "Hombro" })).items).toHaveLength(0);
  });

  it("la búsqueda por título filtra sobre la página", async () => {
    const t = newId("ten");
    await repo.create({ ...exercise(t), title: "Puente de glúteo" });
    await repo.create(exercise(t));
    expect((await repo.list(t, { q: "gluteo" })).items.map((e) => e.title)).toEqual(["Puente de glúteo"]);
  });

  it("un ejercicio archivado sale del listado (y de la zona) pero sigue accesible por id", async () => {
    const t = newId("ten");
    const e = exercise(t);
    await repo.create(e);
    const archived = await repo.archive(t, e.exerciseId, new Date().toISOString());
    expect(archived?.archived).toBe(true);
    expect((await repo.list(t)).items).toHaveLength(0);
    expect((await repo.list(t, { zone: "Hombro" })).items).toHaveLength(0);
    expect((await repo.list(t, { includeArchived: true })).items).toHaveLength(1);
    expect((await repo.get(t, e.exerciseId))?.archived).toBe(true);
  });

  it("archivar o actualizar algo de otro tenant no lo toca (no existe en el tenant del token)", async () => {
    const a = newId("ten");
    const b = newId("ten");
    const e = exercise(a);
    await repo.create(e);
    expect(await repo.archive(b, e.exerciseId, new Date().toISOString())).toBeUndefined();
    expect(await repo.update({ ...e, tenantId: b })).toBe(false);
    expect((await repo.get(a, e.exerciseId))?.archived).toBe(false);
  });

  it("update cambia la zona y reescribe el índice", async () => {
    const t = newId("ten");
    const e = exercise(t);
    await repo.create(e);
    expect(await repo.update({ ...e, bodyZone: "Rodilla", updatedAt: new Date().toISOString() })).toBe(true);
    expect((await repo.list(t, { zone: "Rodilla" })).items).toHaveLength(1);
  });

  it("el catálogo común es visible para todos los tenants y el ejercicio propio, no", async () => {
    const a = newId("ten");
    const b = newId("ten");
    const catalogo = exercise(CATALOG_TENANT_ID);
    const propio = exercise(a);
    await repo.create(catalogo);
    await repo.create(propio);
    // El handler consulta la partición del catálogo para cualquier tenant: es la misma para todos.
    expect((await repo.list(CATALOG_TENANT_ID, { limit: 100 })).items.some((e) => e.exerciseId === catalogo.exerciseId)).toBe(true);
    expect((await repo.list(b)).items.some((e) => e.exerciseId === propio.exerciseId)).toBe(false);
    expect(await repo.get(b, propio.exerciseId)).toBeUndefined();
  });

  it("copiar un ejercicio del catálogo lo deja en la biblioteca del tenant", async () => {
    const t = newId("ten");
    const original = exercise(CATALOG_TENANT_ID);
    await repo.create(original);
    const copia = { ...original, tenantId: t, exerciseId: newId("exe") };
    await repo.create(copia);
    expect((await repo.get(t, copia.exerciseId))?.title).toBe(original.title);
    expect((await repo.get(CATALOG_TENANT_ID, original.exerciseId))?.tenantId).toBe(CATALOG_TENANT_ID);
  });
});
