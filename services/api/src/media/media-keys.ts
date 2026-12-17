/**
 * Claves de objetos en S3 para los vídeos de ejercicios.
 *
 *   tenants/<tenantId>/exercises/<exerciseId>/<uuid>.<ext>
 *
 * Las subidas van primero a `uploads-pending/<clave final>`: una regla de ciclo de vida
 * borra a las 24 h lo que nunca se confirma, y al confirmar se copia a la clave final.
 *
 * Igual que en DynamoDB, el prefijo del tenant va siempre primero: permite limitar el
 * acceso por IAM por prefijo y comprobar a quién pertenece una clave antes de firmarla.
 */
import { randomUUID } from "node:crypto";
import { ALLOWED_VIDEO_TYPES, type VideoContentType } from "@tartean/domain";

const SAFE_SEGMENT = /^[A-Za-z0-9_-]+$/;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const KEY_RE = new RegExp(`^tenants/([A-Za-z0-9_-]+)/exercises/([A-Za-z0-9_-]+)/(${UUID})\\.(mp4|mov)$`);

function assertSafe(part: string, label: string): string {
  if (!part || !SAFE_SEGMENT.test(part)) {
    throw new Error(`Valor no válido para ${label}: solo letras, números, "_" y "-"`);
  }
  return part;
}

export const exerciseMediaPrefix = (tenantId: string, exerciseId: string) =>
  `tenants/${assertSafe(tenantId, "tenantId")}/exercises/${assertSafe(exerciseId, "exerciseId")}/`;

export function exerciseVideoKey(tenantId: string, exerciseId: string, contentType: VideoContentType, uuid: string = randomUUID()): string {
  const ext = ALLOWED_VIDEO_TYPES[contentType];
  if (!ext) throw new Error("Tipo de vídeo no permitido");
  if (!new RegExp(`^${UUID}$`).test(uuid)) throw new Error("uuid no válido");
  return `${exerciseMediaPrefix(tenantId, exerciseId)}${uuid}.${ext}`;
}

/** Descompone una clave. Devuelve undefined si no tiene exactamente la forma esperada (sin `..`, barras extra, etc.). */
export function parseExerciseVideoKey(key: string) {
  const m = KEY_RE.exec(key);
  if (!m) return undefined;
  return { tenantId: m[1]!, exerciseId: m[2]!, contentType: (m[4] === "mp4" ? "video/mp4" : "video/quicktime") as VideoContentType };
}

/** ¿Es una clave bien formada de ESTE tenant y ESTE ejercicio? */
export function keyBelongsTo(key: string, tenantId: string, exerciseId: string): boolean {
  const p = parseExerciseVideoKey(key);
  return !!p && p.tenantId === tenantId && p.exerciseId === exerciseId;
}

/** Prefijo de las subidas sin confirmar (con regla de borrado a las 24 h en el bucket). */
export const PENDING_PREFIX = "uploads-pending/";

export const pendingUploadKey = (finalKey: string) => {
  if (!parseExerciseVideoKey(finalKey)) throw new Error("Clave final no válida");
  return `${PENDING_PREFIX}${finalKey}`;
};

/** Clave final a partir de una clave de subida pendiente; undefined si no es una clave pendiente válida. */
export function finalKeyFromPending(key: string): string | undefined {
  if (!key.startsWith(PENDING_PREFIX)) return undefined;
  const finalKey = key.slice(PENDING_PREFIX.length);
  return parseExerciseVideoKey(finalKey) ? finalKey : undefined;
}
