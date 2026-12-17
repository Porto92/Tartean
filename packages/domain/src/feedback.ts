import { z } from "zod";
import { FeedbackEntry, type FeedbackField } from "./entities.js";

/** Zona horaria de la consulta. En el MVP todas están en España peninsular. */
export const CLINIC_TIME_ZONE = "Europe/Madrid";

/**
 * Feedback que se pide si el ejercicio no tiene uno configurado.
 * Provisional hasta que la fisioterapeuta decida (issue #1).
 */
export const DEFAULT_FEEDBACK_FIELDS: FeedbackField[] = [
  { kind: "scale", key: "dolor", label: "¿Cuánto dolor has sentido?", min: 0, max: 10, minLabel: "Nada", maxLabel: "Máximo" },
  { kind: "scale", key: "dificultad", label: "¿Te ha resultado difícil?", min: 0, max: 10, minLabel: "Muy fácil", maxLabel: "Muy difícil" },
];

export const effectiveFeedbackFields = (fields: FeedbackField[] | undefined): FeedbackField[] =>
  fields && fields.length > 0 ? fields : DEFAULT_FEEDBACK_FIELDS;

const LocalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Registro de un ejercicio hecho (o intentado) con su feedback. Inmutable: forma parte de la historia clínica. */
export const Execution = FeedbackEntry.extend({
  planVersion: z.number().int().min(1),
  /** Día local de la consulta en que cuenta el registro (para "hoy" y la adherencia). */
  localDate: LocalDate,
  /** Generado por el cliente: reintentar la misma petición no duplica el registro. */
  clientRequestId: z.string().uuid(),
});
export type Execution = z.infer<typeof Execution>;

/** Lo que envía la app del paciente. */
export const ExecutionBody = z
  .object({
    clientRequestId: z.string().uuid(),
    exerciseId: z.string().regex(/^exe_[0-9a-f]{32}$/),
    completed: z.boolean(),
    setsDone: z.number().int().min(0).max(20).optional(),
    answers: z.record(z.string().max(60), z.union([z.number(), z.boolean(), z.string().max(2000)])).default({}),
    /** Cuándo lo hizo, si se registra más tarde (modo sin conexión). Por defecto, ahora. */
    performedAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict();
export type ExecutionBody = z.infer<typeof ExecutionBody>;

export const FeedbackRangeQuery = z
  .object({
    from: LocalDate,
    to: LocalDate,
  })
  .strict()
  .refine((q) => q.from <= q.to, { message: "from debe ser anterior o igual a to", path: ["to"] });

export interface AnswerIssue {
  path: (string | number)[];
  message: string;
}

/**
 * Comprueba las respuestas contra los campos de feedback del ejercicio.
 * Las escalas y los sí/no son obligatorios si el ejercicio se completó; el texto libre siempre es opcional.
 * Devuelve un problema por campo, para mostrarlo junto a cada pregunta.
 */
export function validateAnswers(fields: FeedbackField[], answers: Record<string, unknown>, completed: boolean): AnswerIssue[] {
  const issues: AnswerIssue[] = [];
  const known = new Set(fields.map((f) => f.key));
  for (const key of Object.keys(answers)) {
    if (!known.has(key)) issues.push({ path: ["answers", key], message: "Pregunta desconocida para este ejercicio" });
  }
  for (const f of fields) {
    const v = answers[f.key];
    const path = ["answers", f.key];
    if (v === undefined) {
      if (completed && f.kind !== "text") issues.push({ path, message: `Falta responder: ${f.label}` });
      continue;
    }
    if (f.kind === "scale") {
      if (typeof v !== "number" || !Number.isInteger(v) || v < f.min || v > f.max) {
        issues.push({ path, message: `Debe ser un número entero entre ${f.min} y ${f.max}` });
      }
    } else if (f.kind === "boolean") {
      if (typeof v !== "boolean") issues.push({ path, message: "Debe ser sí o no" });
    } else if (typeof v !== "string" || v.length > f.maxLength) {
      issues.push({ path, message: `Texto de ${f.maxLength} caracteres como máximo` });
    }
  }
  return issues;
}

// ---------- Fechas en la zona horaria de la consulta ----------

const partsFmt = (timeZone: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });

function parts(instant: Date, timeZone: string) {
  const p = Object.fromEntries(partsFmt(timeZone).formatToParts(instant).map((x) => [x.type, x.value]));
  return p as Record<string, string>;
}

const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Día local (YYYY-MM-DD) y día de la semana (1 = lunes … 7 = domingo) de un instante en una zona horaria. */
export function localDay(instant: Date, timeZone = CLINIC_TIME_ZONE): { date: string; weekday: number } {
  const p = parts(instant, timeZone);
  return { date: `${p.year}-${p.month}-${p.day}`, weekday: WEEKDAYS[p.weekday!]! };
}

/** Diferencia en ms entre la hora local de la zona y UTC en un instante dado. */
function offsetMs(instant: Date, timeZone: string): number {
  const p = parts(instant, timeZone);
  const asUtc = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Instantes UTC en que empieza y termina (exclusivo) un día local. Correcto en los cambios de hora. */
export function localDayBounds(date: string, timeZone = CLINIC_TIME_ZONE): { start: Date; end: Date } {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const startOf = (yy: number, mm: number, dd: number) => {
    const guess = Date.UTC(yy, mm - 1, dd);
    let t = guess - offsetMs(new Date(guess), timeZone);
    t = guess - offsetMs(new Date(t), timeZone);
    return new Date(t);
  };
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return { start: startOf(y, m, d), end: startOf(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()) };
}
