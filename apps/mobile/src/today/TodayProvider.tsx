import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { localDay, type ExecutionBody } from "@tartean/domain";
import { UnauthorizedError } from "../api/client";
import { useAuth } from "../auth/AuthProvider";
import { getToday, postExecution } from "./api";
import { loadActiveDays, markActiveDay } from "./history";
import { clearLocalData, ensureOwner, loadTodayCache, saveTodayCache } from "./local-data";
import { enqueue, flush, listPending, type PendingExecution } from "./pending-queue";
import { currentStreak, weekAdherence } from "./logic";
import type { TodayItem, TodayResponse } from "./types";
import { uuidv4 } from "./uuid";

/** Cada cuánto se reintenta el envío mientras haya registros guardados (no hay detector de red nativo). */
const RETRY_MS = 30_000;

export interface SubmitInput {
  exerciseId: string;
  completed: boolean;
  setsDone?: number;
  answers: ExecutionBody["answers"];
}

interface TodayState {
  loading: boolean;
  error: string | null;
  today: TodayResponse | null;
  /** true si lo que se ve es la copia guardada porque no hay conexión. */
  stale: boolean;
  /** Registros guardados en el móvil que aún no se han enviado. */
  pending: PendingExecution[];
  streak: number;
  week: { done: number; elapsed: number };
  /** Estado efectivo: lo del servidor más lo guardado sin enviar. */
  statusOf: (item: TodayItem) => "hecho" | "intentado" | "pendiente";
  refresh: () => Promise<void>;
  /** Guarda el registro en el móvil (siempre) y lo intenta enviar. Devuelve si ya está en el servidor. */
  submit: (input: SubmitInput) => Promise<{ sent: boolean }>;
  /** Intenta enviar lo pendiente y, si se puede, borra los datos locales. Para cerrar sesión. */
  signOutClean: () => Promise<void>;
}

const Ctx = createContext<TodayState | null>(null);

export function TodayProvider({ children, now = () => new Date() }: { children: ReactNode; now?: () => Date }) {
  const { session, getToken, signOut } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [stale, setStale] = useState(false);
  const [pending, setPending] = useState<PendingExecution[]>([]);
  const [days, setDays] = useState<Set<string>>(new Set());
  const flushing = useRef(false);

  const sendOne = useCallback(
    async (item: PendingExecution) => {
      const token = await getToken();
      return token ? postExecution(token, item) : "unauthorized";
    },
    [getToken],
  );

  const flushPending = useCallback(async () => {
    if (flushing.current) return false;
    flushing.current = true;
    try {
      const result = await flush(sendOne);
      setPending(await listPending());
      return result.sent.length > 0;
    } finally {
      flushing.current = false;
    }
  }, [sendOne]);

  const load = useCallback(async () => {
    setError(null);
    const todayDate = localDay(now()).date;
    try {
      const token = await getToken();
      if (!token) return;
      await ensureOwner(session?.email ?? "");
      setDays(await loadActiveDays());
      setPending(await listPending());
      await flushPending();
      const fresh = await getToday(token);
      await saveTodayCache(fresh);
      setToday(fresh);
      setStale(false);
      if (fresh.items.some((i) => i.status === "hecho")) setDays(await markActiveDay(fresh.date));
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        await signOut();
        return;
      }
      const cached = await loadTodayCache(todayDate);
      if (cached) {
        setToday(cached);
        setStale(true);
      } else {
        setError(err instanceof Error ? err.message : "No hemos podido cargar tus ejercicios.");
      }
    } finally {
      setLoading(false);
    }
    // `now` es estable en la app; en tests se pasa fijo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getToken, signOut, flushPending, session?.email]);

  useEffect(() => {
    void load();
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Al volver a la app y cada cierto tiempo, mientras haya algo sin enviar.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void load();
    });
    return () => sub.remove();
  }, [load]);
  useEffect(() => {
    if (pending.length === 0) return;
    const t = setInterval(() => void flushPending(), RETRY_MS);
    return () => clearInterval(t);
  }, [pending.length, flushPending]);

  const submit = useCallback(
    async (input: SubmitInput) => {
      const performedAt = now();
      const body: ExecutionBody = {
        clientRequestId: uuidv4(),
        exerciseId: input.exerciseId,
        completed: input.completed,
        ...(input.setsDone !== undefined ? { setsDone: input.setsDone } : {}),
        answers: input.answers,
        performedAt: performedAt.toISOString(),
      };
      // Primero al disco: si la app se cierra o no hay red, el registro no se pierde.
      await enqueue(body);
      if (input.completed) setDays(await markActiveDay(localDay(performedAt).date));
      setPending(await listPending());
      await flushPending();
      const stillPending = (await listPending()).some((p) => p.clientRequestId === body.clientRequestId);
      setPending(await listPending());
      return { sent: !stillPending };
    },
    [flushPending, now],
  );

  const signOutClean = useCallback(async () => {
    await flushPending();
    await clearLocalData();
    await signOut();
  }, [flushPending, signOut]);

  const statusOf = useCallback(
    (item: TodayItem) => {
      // Solo cuentan los guardados hoy: uno de ayer sin enviar no marca el ejercicio de hoy.
      const mine = pending.filter((p) => p.exerciseId === item.exerciseId && (!p.performedAt || localDay(new Date(p.performedAt)).date === today?.date));
      if (item.status === "hecho" || mine.some((p) => p.completed)) return "hecho" as const;
      if (item.status === "intentado" || mine.length > 0) return "intentado" as const;
      return "pendiente" as const;
    },
    [pending, today?.date],
  );

  const day = localDay(now());
  const streak = currentStreak(days, day.date);
  const week = weekAdherence(days, day.date, day.weekday);

  const value = useMemo<TodayState>(
    () => ({ loading, error, today, stale, pending, streak, week, statusOf, refresh: load, submit, signOutClean }),
    [loading, error, today, stale, pending, streak, week, statusOf, load, submit, signOutClean],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useToday(): TodayState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useToday debe usarse dentro de <TodayProvider>");
  return v;
}
