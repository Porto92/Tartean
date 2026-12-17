import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { z } from "zod";
import { S3Client } from "@aws-sdk/client-s3";
import {
  ALLOWED_VIDEO_TYPES,
  CATALOG_TENANT_ID,
  ConfirmMediaRequest,
  MAX_VIDEO_BYTES,
  UploadUrlRequest,
  type Exercise,
} from "@tartean/domain";
import { createDocumentClient, tableName } from "../data/client.js";
import { PlansRepository } from "../data/plans-repository.js";
import { ExercisesRepository, MAX_MEDIA_PER_EXERCISE } from "../data/exercises-repository.js";
import { authFromEvent, UnauthorizedError } from "../http/auth.js";
import { json, problem } from "../http/response.js";
import { exerciseVideoKey, finalKeyFromPending, keyBelongsTo, parseExerciseVideoKey, pendingUploadKey } from "../media/media-keys.js";
import { denyAllPatientAccess, planBasedPatientAccess, S3MediaStorage, type MediaStorage, type PatientExerciseAccess } from "../media/media-storage.js";

export type MediaExercisesStore = Pick<ExercisesRepository, "get" | "addMedia">;

const ExerciseId = z.string().regex(/^exe_[0-9a-f]{32}$/, "Identificador de ejercicio no válido");
const MediaIndex = z.coerce.number().int().min(0).max(MAX_MEDIA_PER_EXERCISE - 1);

export function makeHandler(
  repo: MediaExercisesStore,
  storage: MediaStorage,
  patientAccess: PatientExerciseAccess = denyAllPatientAccess,
) {
  return async (event: APIGatewayProxyEventV2WithJWTAuthorizer) => {
    try {
      // El tenant sale SIEMPRE del token.
      const auth = authFromEvent(event);
      const routeKey = event.routeKey;
      const isUpload = routeKey === "POST /exercises/{id}/media/upload-url";
      const isConfirm = routeKey === "POST /exercises/{id}/media/confirm";
      const isRead = routeKey === "GET /exercises/{id}/media/{index}/url";
      if (!isUpload && !isConfirm && !isRead) return problem(405, "Método no permitido");

      const id = ExerciseId.parse(event.pathParameters?.id);

      if (isRead) {
        const index = MediaIndex.parse(event.pathParameters?.index);
        const own = await repo.get(auth.tenantId, id);
        const exercise = own ?? (await repo.get(CATALOG_TENANT_ID, id));
        if (!exercise) return problem(404, "Ejercicio no encontrado");
        // Un paciente solo ve los ejercicios de su pauta. Sin acceso, 404 igual que si no existiera.
        if (auth.role === "paciente" && !(await patientAccess.canPatientSeeExercise(auth.tenantId, auth.profileId, id))) {
          return problem(404, "Ejercicio no encontrado");
        }
        const media = exercise.media[index];
        if (media?.kind !== "video" || !keyBelongsTo(media.key, exercise.tenantId, id)) return problem(404, "Vídeo no encontrado");
        const signed = await storage.presignRead(media.key);
        return json(200, { url: signed.url, expiresInSeconds: signed.expiresInSeconds });
      }

      // Subida y confirmación: solo profesionales, solo ejercicios propios.
      if (auth.role === "paciente") return problem(403, "Solo los profesionales suben vídeos");
      if (auth.tenantId === CATALOG_TENANT_ID) return problem(403, "El catálogo común es de solo lectura");
      const own = await repo.get(auth.tenantId, id);
      if (!own) {
        const shared = await repo.get(CATALOG_TENANT_ID, id);
        return shared ? problem(403, "El catálogo común es de solo lectura") : problem(404, "Ejercicio no encontrado");
      }

      if (isUpload) {
        const req = UploadUrlRequest.parse(JSON.parse(event.body ?? "{}"));
        if (own.media.length >= MAX_MEDIA_PER_EXERCISE) return problem(409, "El ejercicio ya tiene el máximo de medios");
        // Se sube a la zona pendiente; solo pasa a la definitiva al confirmar.
        const key = pendingUploadKey(exerciseVideoKey(auth.tenantId, id, req.contentType));
        const signed = await storage.presignUpload(key, req.contentType, req.sizeBytes);
        return json(200, {
          key,
          uploadUrl: signed.url,
          method: "PUT",
          expiresInSeconds: signed.expiresInSeconds,
          // El cliente debe enviar exactamente estas cabeceras.
          headers: { "content-type": req.contentType, "content-length": String(req.sizeBytes) },
        });
      }

      // POST .../media/confirm
      const req = ConfirmMediaRequest.parse(JSON.parse(event.body ?? "{}"));
      // La clave debe ser una subida pendiente bien formada de este tenant y este ejercicio; si no, 400 sin consultar S3.
      const finalKey = finalKeyFromPending(req.key);
      const parsed = finalKey ? parseExerciseVideoKey(finalKey) : undefined;
      if (!finalKey || !parsed || !keyBelongsTo(finalKey, auth.tenantId, id)) return problem(400, "La clave no corresponde a este ejercicio");
      if (own.media.some((m) => m.kind === "video" && m.key === finalKey)) return json(200, withSource(own)); // idempotente
      const info = await storage.head(req.key);
      if (!info) return problem(404, "Todavía no se ha subido ese vídeo");
      if (info.contentType !== parsed.contentType || ALLOWED_VIDEO_TYPES[parsed.contentType] === undefined) {
        return problem(400, "El tipo del vídeo subido no es el esperado");
      }
      if (info.sizeBytes < 1 || info.sizeBytes > MAX_VIDEO_BYTES) return problem(400, "El tamaño del vídeo subido no es válido");
      await storage.promote(req.key, finalKey);
      const res = await repo.addMedia(auth.tenantId, id, { kind: "video", key: finalKey, durationSeconds: req.durationSeconds }, new Date().toISOString());
      if (res.status === "not_found") return problem(404, "Ejercicio no encontrado");
      if (res.status === "full") return problem(409, "El ejercicio ya tiene el máximo de medios");
      return json(200, withSource(res.exercise));
    } catch (err) {
      if (err instanceof UnauthorizedError) return problem(401, "No autorizado");
      if (err instanceof z.ZodError) return problem(400, "Datos no válidos", err.issues);
      if (err instanceof SyntaxError) return problem(400, "JSON no válido");
      console.error(err);
      return problem(500, "Error interno");
    }
  };
}

const withSource = (e: Exercise) => ({ ...e, source: "own" as const });

function bucketName(): string {
  const b = process.env.TARTEAN_MEDIA_BUCKET;
  if (!b) throw new Error("Falta la variable TARTEAN_MEDIA_BUCKET");
  return b;
}

let cached: ReturnType<typeof makeHandler> | undefined;
export const handler = (event: APIGatewayProxyEventV2WithJWTAuthorizer) =>
  (cached ??= (() => {
    const db = createDocumentClient();
    const table = tableName();
    return makeHandler(
      new ExercisesRepository(db, table),
      new S3MediaStorage(new S3Client({}), bucketName()),
      planBasedPatientAccess(new PlansRepository(db, table)),
    );
  })())(event);
