import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Token de invitación que viaja en el enlace al paciente.
 *
 * Formato: base64url("<tenantId>.<invitationId>.<secreto>").
 * Lleva el tenant y la invitación para poder buscarla sin salir de la partición del tenant;
 * el secreto (256 bits) es lo que da acceso, y en la base de datos solo se guarda su hash.
 */
export interface DecodedInvitationToken {
  tenantId: string;
  invitationId: string;
  secret: string;
}

const TOKEN_PARTS = /^(ten_[0-9a-f]{32})\.(inv_[0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/;

export function generateSecret(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

export function encodeInvitationToken(t: DecodedInvitationToken): string {
  return Buffer.from(`${t.tenantId}.${t.invitationId}.${t.secret}`, "utf8").toString("base64url");
}

/** Devuelve undefined si el token no tiene el formato esperado (sin dar más detalles). */
export function decodeInvitationToken(token: string): DecodedInvitationToken | undefined {
  let raw: string;
  try {
    raw = Buffer.from(token, "base64url").toString("utf8");
  } catch {
    return undefined;
  }
  const m = TOKEN_PARTS.exec(raw);
  if (!m) return undefined;
  return { tenantId: m[1]!, invitationId: m[2]!, secret: m[3]! };
}

/** Compara en tiempo constante el hash del secreto recibido con el guardado. */
export function secretMatches(secret: string, storedHash: string): boolean {
  const a = Buffer.from(hashSecret(secret), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
