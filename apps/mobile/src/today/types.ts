import type { Exercise, FeedbackField, PlanItem } from "@tartean/domain";

/** Estado de un ejercicio de hoy, tal como lo da `GET /me/today`. */
export type ItemStatus = "hecho" | "intentado" | "pendiente";

export interface TodayItem {
  /** Posición en la pauta; identifica el ejercicio en la ruta de detalle. */
  index: number;
  exerciseId: string;
  title: string;
  bodyZone: string;
  difficulty: Exercise["difficulty"];
  steps: string[];
  commonMistakes: string[];
  materials: Exercise["materials"];
  mediaCount: number;
  dose: Pick<PlanItem, "sets" | "reps" | "holdSeconds" | "side">;
  notes?: string;
  feedbackFields: FeedbackField[];
  status: ItemStatus;
}

export type TodayStatus = "sin_tratamiento" | "sin_pauta" | "pauta_futura" | "pauta_terminada" | "activa";

export interface TodayResponse {
  date: string;
  status: TodayStatus;
  startsOn?: string;
  planId?: string;
  planVersion?: number;
  items: TodayItem[];
}
