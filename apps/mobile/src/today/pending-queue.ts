import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ExecutionBody } from "@tartean/domain";
import type { SendResult } from "./api";

const KEY = "tartean.pendingExecutions";

/** Registro guardado en el móvil a la espera de enviarse. Conserva su `clientRequestId` en cada reintento. */
export type PendingExecution = ExecutionBody;

async function read(): Promise<PendingExecution[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as PendingExecution[]) : [];
  } catch {
    return [];
  }
}

const write = (items: PendingExecution[]) => AsyncStorage.setItem(KEY, JSON.stringify(items));

export const listPending = read;

/** Añade un registro a la cola (si ya estaba con el mismo clientRequestId, no lo duplica). */
export async function enqueue(item: PendingExecution): Promise<void> {
  const items = await read();
  if (items.some((i) => i.clientRequestId === item.clientRequestId)) return;
  await write([...items, item]);
}

export interface FlushResult {
  sent: PendingExecution[];
  dropped: PendingExecution[];
  remaining: number;
  unauthorized: boolean;
}

/**
 * Envía la cola en orden. Se detiene en el primer fallo de red (sin red no tiene sentido seguir)
 * y conserva lo que no se haya enviado. Lo que la API rechaza de forma definitiva se descarta
 * para que no bloquee a los demás.
 */
export async function flush(send: (item: PendingExecution) => Promise<SendResult>): Promise<FlushResult> {
  const items = await read();
  const sent: PendingExecution[] = [];
  const dropped: PendingExecution[] = [];
  let keep = items;
  let unauthorized = false;
  for (const item of items) {
    const result = await send(item);
    if (result === "retry") break;
    if (result === "unauthorized") {
      unauthorized = true;
      break;
    }
    (result === "sent" ? sent : dropped).push(item);
    keep = keep.filter((i) => i.clientRequestId !== item.clientRequestId);
    await write(keep);
  }
  return { sent, dropped, remaining: keep.length, unauthorized };
}
