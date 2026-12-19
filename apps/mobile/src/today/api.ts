import type { ExecutionBody } from "@tartean/domain";
import { OFFLINE_MESSAGE, SERVER_MESSAGE, UnauthorizedError } from "../api/client";
import { config } from "../config";
import type { TodayResponse } from "./types";

/** GET /me/today */
export async function getToday(idToken: string): Promise<TodayResponse> {
  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}/me/today`, { headers: { authorization: `Bearer ${idToken}` } });
  } catch {
    throw new Error(OFFLINE_MESSAGE);
  }
  if (res.status === 401 || res.status === 403) throw new UnauthorizedError("Sesión no válida");
  if (!res.ok) throw new Error(SERVER_MESSAGE);
  return (await res.json()) as TodayResponse;
}

/**
 * Resultado de enviar un registro:
 * - sent: guardado (201) o ya estaba guardado (200, mismo clientRequestId).
 * - retry: sin red o fallo del servidor; se conserva y se reintenta.
 * - rejected: la API lo rechaza y reenviarlo no lo arreglará (p. ej. ejercicio fuera de la pauta).
 * - unauthorized: la sesión ya no vale.
 */
export type SendResult = "sent" | "retry" | "rejected" | "unauthorized";

/** POST /me/executions. Idempotente por `clientRequestId`: reintentar es seguro. */
export async function postExecution(idToken: string, body: ExecutionBody): Promise<SendResult> {
  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}/me/executions`, {
      method: "POST",
      headers: { authorization: `Bearer ${idToken}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return "retry";
  }
  if (res.ok) return "sent";
  if (res.status === 401 || res.status === 403) return "unauthorized";
  if (res.status === 408 || res.status === 429 || res.status >= 500) return "retry";
  return "rejected";
}
