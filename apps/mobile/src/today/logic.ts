import type { Material } from "@tartean/domain";
import type { TodayItem } from "./types";

/** Segundos por repetición cuando la pauta no indica una pausa. */
const SECONDS_PER_REP = 4;
/** Descanso entre series. */
const REST_SECONDS = 30;
/** Si la pauta no da repeticiones ni tiempo, se cuenta media serie de un minuto. */
const FALLBACK_SET_SECONDS = 30;

/**
 * Tiempo estimado de un ejercicio, en minutos (redondeado hacia arriba, mínimo 1).
 * La API no da duración: se calcula desde la dosis. Si es "ambos" lados, se hace dos veces.
 */
export function estimateMinutes(dose: TodayItem["dose"]): number {
  const perRep = dose.holdSeconds ?? SECONDS_PER_REP;
  const perSet = dose.reps !== undefined || dose.holdSeconds !== undefined ? (dose.reps ?? 1) * perRep : FALLBACK_SET_SECONDS;
  const sides = dose.side === "ambos" ? 2 : 1;
  const seconds = dose.sets * perSet * sides + (dose.sets - 1) * REST_SECONDS;
  return Math.max(1, Math.ceil(seconds / 60));
}

export const totalMinutes = (items: TodayItem[]): number => items.reduce((sum, i) => sum + estimateMinutes(i.dose), 0);

/** "3 × 12", "3 × 30 s" o "3 series". */
export function doseLabel(dose: TodayItem["dose"]): string {
  if (dose.reps !== undefined && dose.holdSeconds !== undefined) return `${dose.sets} × ${dose.reps} de ${dose.holdSeconds} s`;
  if (dose.reps !== undefined) return `${dose.sets} × ${dose.reps}`;
  if (dose.holdSeconds !== undefined) return `${dose.sets} × ${dose.holdSeconds} s`;
  return `${dose.sets} ${dose.sets === 1 ? "serie" : "series"}`;
}

export const SIDE_LABEL = { izquierdo: "Lado izquierdo", derecho: "Lado derecho", ambos: "Los dos lados" } as const;

const MATERIAL_LABEL: Record<Material, string> = {
  esterilla: "Esterilla",
  banda_elastica: "Banda elástica",
  fitball: "Fitball",
  silla: "Silla",
  mancuernas: "Mancuernas",
  toalla: "Toalla",
  pared: "Pared",
  ninguno: "Sin material",
};

/** Material para mostrar; "ninguno" no es material. */
export const materialLabels = (materials: Material[]): string[] => materials.filter((m) => m !== "ninguno").map((m) => MATERIAL_LABEL[m]);

export function greeting(hour: number): string {
  if (hour < 6 || hour >= 21) return "Buenas noches";
  if (hour < 14) return "Buenos días";
  return "Buenas tardes";
}

export const exerciseCount = (n: number): string => (n === 1 ? "1 ejercicio" : `${n} ejercicios`);

const MS_DAY = 24 * 3600 * 1000;
/** Suma días a una fecha YYYY-MM-DD (en UTC, sin husos: son fechas de calendario). */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * MS_DAY).toISOString().slice(0, 10);
}

/**
 * Racha: días seguidos con algún ejercicio hecho, contando hacia atrás desde hoy.
 * Si hoy todavía no has hecho nada, la racha de ayer sigue viva (no se rompe hasta que acaba el día).
 */
export function currentStreak(doneDates: ReadonlySet<string>, today: string): number {
  let day = doneDates.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (doneDates.has(day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}

/** Días con ejercicio de la semana en curso (lunes a hoy) y días transcurridos de la semana. */
export function weekAdherence(doneDates: ReadonlySet<string>, today: string, weekday: number): { done: number; elapsed: number } {
  let done = 0;
  for (let i = 0; i < weekday; i += 1) if (doneDates.has(addDays(today, -i))) done += 1;
  return { done, elapsed: weekday };
}

/** Textos de racha y semana, siempre en positivo: sin racha no se muestra nada que reste. */
export function progressMessages(streak: number, week: { done: number; elapsed: number }): string[] {
  const out: string[] = [];
  if (streak >= 2) out.push(`Llevas ${streak} días seguidos. Buen ritmo.`);
  else if (streak === 1) out.push("Ya llevas 1 día. Un buen comienzo.");
  if (week.done > 0) out.push(`Esta semana has hecho ejercicio ${week.done} de ${week.elapsed} ${week.elapsed === 1 ? "día" : "días"}.`);
  return out;
}
