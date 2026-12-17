import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { z } from "zod";
import {
  CATALOG_TENANT_ID,
  Exercise,
  ExerciseShape,
  newId,
  hasUniqueFeedbackKeys,
  uniqueFeedbackKeysIssue,
} from "@tartean/domain";
import { createDocumentClient, tableName } from "../data/client.js";
import { ExercisesRepository } from "../data/exercises-repository.js";
import { authFromEvent, UnauthorizedError } from "../http/auth.js";
import { json, problem } from "../http/response.js";

/** Lo que el handler necesita del repositorio (permite probarlo sin DynamoDB). */
export type ExercisesStore = Pick<ExercisesRepository, "create" | "get" | "update" | "archive" | "list">;

/** Lo que envía el cliente al crear: el servidor pone tenant, ids, autor, fechas y estado. */
const CreateExerciseBody = ExerciseShape.omit({
  tenantId: true,
  exerciseId: true,
  createdBy: true,
  createdAt: true,
  updatedAt: true,
  archived: true,
}).refine((e) => hasUniqueFeedbackKeys(e.feedbackFields), uniqueFeedbackKeysIssue);

/** Al actualizar, un campo que no se puede cambiar (tenantId, exerciseId, createdBy…) es un error, no se ignora. */
const UpdateExerciseBody = ExerciseShape.omit({
  tenantId: true,
  exerciseId: true,
  createdBy: true,
  createdAt: true,
  updatedAt: true,
  archived: true,
})
  .strict()
  .refine((e) => hasUniqueFeedbackKeys(e.feedbackFields), uniqueFeedbackKeysIssue);

const ExerciseId = z.string().regex(/^exe_[0-9a-f]{32}$/, "Identificador de ejercicio no válido");

const ListQuery = z.object({
  zone: z.string().trim().min(1).max(60).optional(),
  q: z.string().trim().min(1).max(120).optional(),
  source: z.enum(["catalog", "own", "all"]).default("all"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(2000).optional(),
});

const encodeCursor = (c: Record<string, unknown> | undefined) =>
  c ? Buffer.from(JSON.stringify(c)).toString("base64url") : undefined;

function decodeCursor(raw: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // cae al error de abajo
  }
  throw new z.ZodError([{ code: "custom", path: ["cursor"], message: "Cursor no válido" }]);
}

function parseBody(event: APIGatewayProxyEventV2WithJWTAuthorizer): unknown {
  return JSON.parse(event.body ?? "{}");
}

export function makeHandler(repo: ExercisesStore) {
  return async (event: APIGatewayProxyEventV2WithJWTAuthorizer) => {
    try {
      // El tenant sale SIEMPRE del token.
      const auth = authFromEvent(event);
      if (auth.role === "paciente") return problem(403, "Solo los profesionales gestionan la biblioteca");

      const routeKey = event.routeKey;
      const isRead = routeKey === "GET /exercises" || routeKey === "GET /exercises/{id}";
      const known = isRead || ["POST /exercises", "PUT /exercises/{id}", "POST /exercises/{id}/archive", "POST /exercises/{id}/copy"].includes(routeKey);
      if (!known) return problem(405, "Método no permitido");
      // Nadie escribe en el catálogo común por la API, tampoco con un token de ese tenant.
      if (!isRead && auth.tenantId === CATALOG_TENANT_ID) return problem(403, "El catálogo común es de solo lectura");

      if (routeKey === "GET /exercises") {
        const query = ListQuery.parse(event.queryStringParameters ?? {});
        const opts = { limit: query.limit, zone: query.zone, q: query.q };
        if (query.source === "all") {
          if (query.cursor) throw new z.ZodError([{ code: "custom", path: ["cursor"], message: "cursor solo se admite con source=own o source=catalog" }]);
          const [own, catalog] = await Promise.all([repo.list(auth.tenantId, opts), repo.list(CATALOG_TENANT_ID, opts)]);
          return json(200, {
            items: [
              ...own.items.map((e) => ({ ...e, source: "own" as const })),
              ...catalog.items.map((e) => ({ ...e, source: "catalog" as const })),
            ],
          });
        }
        const tenant = query.source === "catalog" ? CATALOG_TENANT_ID : auth.tenantId;
        const page = await repo.list(tenant, { ...opts, cursor: query.cursor ? decodeCursor(query.cursor) : undefined });
        return json(200, { items: page.items.map((e) => ({ ...e, source: query.source })), cursor: encodeCursor(page.cursor) });
      }

      if (routeKey === "POST /exercises") {
        const body = CreateExerciseBody.parse(parseBody(event));
        const now = new Date().toISOString();
        const exercise = Exercise.parse({
          ...body,
          tenantId: auth.tenantId,
          exerciseId: newId("exe"),
          createdBy: auth.profileId,
          createdAt: now,
          updatedAt: now,
        });
        await repo.create(exercise);
        return json(201, exercise);
      }

      // Rutas con {id}
      const id = ExerciseId.parse(event.pathParameters?.id);
      const own = await repo.get(auth.tenantId, id);

      if (routeKey === "GET /exercises/{id}") {
        if (own) return json(200, { ...own, source: "own" });
        const shared = await repo.get(CATALOG_TENANT_ID, id);
        return shared ? json(200, { ...shared, source: "catalog" }) : problem(404, "Ejercicio no encontrado");
      }

      if (routeKey === "POST /exercises/{id}/copy") {
        const original = await repo.get(CATALOG_TENANT_ID, id);
        if (!original || original.archived) return problem(404, "Ejercicio no encontrado en el catálogo");
        const now = new Date().toISOString();
        const copy = Exercise.parse({
          ...original,
          tenantId: auth.tenantId,
          exerciseId: newId("exe"),
          archived: false,
          createdBy: auth.profileId,
          createdAt: now,
          updatedAt: now,
        });
        await repo.create(copy);
        return json(201, { ...copy, source: "own" });
      }

      // PUT y archive: solo sobre ejercicios propios. Uno del catálogo es 403; uno ajeno o inexistente, 404.
      if (!own) {
        const shared = await repo.get(CATALOG_TENANT_ID, id);
        return shared ? problem(403, "El catálogo común es de solo lectura") : problem(404, "Ejercicio no encontrado");
      }

      if (routeKey === "PUT /exercises/{id}") {
        const body = UpdateExerciseBody.parse(parseBody(event));
        // Los vídeos solo se gestionan con las rutas de media (subir/confirmar): un PUT nunca los borra ni los cambia.
        const updated = Exercise.parse({ ...own, ...body, media: own.media, updatedAt: new Date().toISOString() });
        const ok = await repo.update(updated);
        return ok ? json(200, updated) : problem(404, "Ejercicio no encontrado");
      }

      // POST /exercises/{id}/archive
      const archived = await repo.archive(auth.tenantId, id, new Date().toISOString());
      return archived ? json(200, archived) : problem(404, "Ejercicio no encontrado");
    } catch (err) {
      if (err instanceof UnauthorizedError) return problem(401, "No autorizado");
      if (err instanceof z.ZodError) return problem(400, "Datos no válidos", err.issues);
      if (err instanceof SyntaxError) return problem(400, "JSON no válido");
      console.error(err);
      return problem(500, "Error interno");
    }
  };
}

/** El repositorio se crea en la primera petición: así el módulo se puede importar sin variables de entorno. */
let cached: ReturnType<typeof makeHandler> | undefined;
export const handler = (event: APIGatewayProxyEventV2WithJWTAuthorizer) =>
  (cached ??= makeHandler(new ExercisesRepository(createDocumentClient(), tableName())))(event);
