import type { Exercise } from "@tartean/domain";
import type { ApiClient } from "./client";

/** Un ejercicio tal como lo devuelve la API: con su origen (propio o catálogo común). */
export type ExerciseDto = Exercise & { source: "own" | "catalog" };

/** Lo que se envía al crear o actualizar (el servidor pone tenant, id, autor y fechas). */
export type ExerciseInput = Pick<
  Exercise,
  "title" | "bodyZone" | "goal" | "difficulty" | "steps" | "commonMistakes" | "materials" | "media" | "feedbackFields"
>;

export type ExerciseSource = "own" | "catalog" | "all";

export interface ListExercisesParams {
  zone?: string;
  q?: string;
  source?: ExerciseSource;
  limit?: number;
  cursor?: string;
}

export interface ExercisePage {
  items: ExerciseDto[];
  /** Solo viene con source=own o source=catalog y si quedan más. */
  cursor?: string;
}

export function listExercises(api: ApiClient, params: ListExercisesParams = {}): Promise<ExercisePage> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") qs.set(k, String(v));
  const suffix = qs.toString();
  return api.request<ExercisePage>("GET", `/exercises${suffix ? `?${suffix}` : ""}`);
}

export const getExercise = (api: ApiClient, id: string) => api.request<ExerciseDto>("GET", `/exercises/${id}`);

export const createExercise = (api: ApiClient, input: ExerciseInput) => api.request<Exercise>("POST", "/exercises", input);

/** Ojo: la API reemplaza también `media`; hay que enviar siempre los medios actuales. */
export const updateExercise = (api: ApiClient, id: string, input: ExerciseInput) =>
  api.request<Exercise>("PUT", `/exercises/${id}`, input);

export const archiveExercise = (api: ApiClient, id: string) => api.request<Exercise>("POST", `/exercises/${id}/archive`);

export const copyExercise = (api: ApiClient, id: string) => api.request<ExerciseDto>("POST", `/exercises/${id}/copy`);
