import { ALLOWED_VIDEO_TYPES, MAX_VIDEO_BYTES, hasUniqueFeedbackKeys, type Exercise, type FeedbackField, type Material, type VideoContentType } from "@tartean/domain";
import type { ExerciseInput } from "../../api/exercises";

let counter = 0;
export const uid = () => `i${++counter}`;

export interface StepItem {
  id: string;
  text: string;
}

/** Campo de feedback en edición. `key` solo viene relleno si ya existía: las respuestas guardadas dependen de él. */
export interface FeedbackDraft {
  id: string;
  kind: FeedbackField["kind"];
  key?: string;
  label: string;
  min: string;
  max: string;
  minLabel: string;
  maxLabel: string;
  maxLength: string;
}

export interface FormState {
  title: string;
  bodyZone: string;
  goal: string;
  difficulty: Exercise["difficulty"];
  steps: StepItem[];
  mistakes: StepItem[];
  materials: Material[];
  feedback: FeedbackDraft[];
}

export const newFeedback = (kind: FeedbackField["kind"], label = ""): FeedbackDraft => ({
  id: uid(),
  kind,
  label,
  min: "0",
  max: kind === "scale" ? "10" : "",
  minLabel: "",
  maxLabel: "",
  maxLength: "500",
});

/** Por defecto, una escala de dolor de 0 a 10. */
export const defaultPainScale = (): FeedbackDraft => ({ ...newFeedback("scale", "Dolor"), key: "dolor", minLabel: "Nada", maxLabel: "Máximo" });

export function emptyForm(): FormState {
  return {
    title: "",
    bodyZone: "",
    goal: "",
    difficulty: "media",
    steps: [{ id: uid(), text: "" }],
    mistakes: [],
    materials: [],
    feedback: [defaultPainScale()],
  };
}

export function formFromExercise(e: Exercise): FormState {
  return {
    title: e.title,
    bodyZone: e.bodyZone,
    goal: e.goal ?? "",
    difficulty: e.difficulty,
    steps: e.steps.map((text) => ({ id: uid(), text })),
    mistakes: e.commonMistakes.map((text) => ({ id: uid(), text })),
    materials: e.materials,
    feedback: e.feedbackFields.map((f) => ({
      ...newFeedback(f.kind, f.label),
      key: f.key,
      ...(f.kind === "scale" ? { min: String(f.min), max: String(f.max), minLabel: f.minLabel, maxLabel: f.maxLabel } : {}),
      ...(f.kind === "text" ? { maxLength: String(f.maxLength) } : {}),
    })),
  };
}

export function slugKey(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

/** Clave de cada campo: la que ya tenía o, si es nuevo, la que sale de su etiqueta. */
export const feedbackKey = (f: FeedbackDraft) => f.key ?? slugKey(f.label);

export interface FormErrors {
  title?: string;
  bodyZone?: string;
  goal?: string;
  steps?: string;
  mistakes?: string;
  materials?: string;
  feedback?: string;
  /** Error por id de campo de feedback. */
  feedbackItems: Record<string, string>;
}

const intOf = (s: string) => (/^-?\d+$/.test(s.trim()) ? Number(s) : NaN);

/** Reglas coherentes con ExerciseShape de @tartean/domain. */
export function validateForm(f: FormState): FormErrors {
  const errors: FormErrors = { feedbackItems: {} };
  const title = f.title.trim();
  if (!title) errors.title = "Escribe un título.";
  else if (title.length > 120) errors.title = "El título puede tener hasta 120 caracteres.";
  const zone = f.bodyZone.trim();
  if (!zone) errors.bodyZone = "Indica la zona del cuerpo.";
  else if (zone.length > 60) errors.bodyZone = "La zona puede tener hasta 60 caracteres.";
  if (f.goal.trim().length > 120) errors.goal = "El objetivo puede tener hasta 120 caracteres.";

  const steps = f.steps.map((s) => s.text.trim()).filter(Boolean);
  if (steps.length === 0) errors.steps = "Añade al menos un paso.";
  else if (steps.length > 20) errors.steps = "Puedes añadir hasta 20 pasos.";
  else if (steps.some((s) => s.length > 400)) errors.steps = "Cada paso puede tener hasta 400 caracteres.";

  const mistakes = f.mistakes.map((s) => s.text.trim()).filter(Boolean);
  if (mistakes.length > 10) errors.mistakes = "Puedes añadir hasta 10 errores comunes.";
  else if (mistakes.some((s) => s.length > 400)) errors.mistakes = "Cada error común puede tener hasta 400 caracteres.";

  if (f.materials.length === 0) errors.materials = "Elige el material, o \"Sin material\" si no hace falta ninguno.";

  for (const d of f.feedback) {
    if (!d.label.trim()) errors.feedbackItems[d.id] = "Escribe la pregunta que verá el paciente.";
    else if (!feedbackKey(d)) errors.feedbackItems[d.id] = "Usa letras o números en la pregunta.";
    else if (d.kind === "scale") {
      const min = intOf(d.min);
      const max = intOf(d.max);
      if (Number.isNaN(min) || Number.isNaN(max)) errors.feedbackItems[d.id] = "El mínimo y el máximo deben ser números enteros.";
      else if (min >= max) errors.feedbackItems[d.id] = "El máximo debe ser mayor que el mínimo.";
    } else if (d.kind === "text") {
      const n = intOf(d.maxLength);
      if (Number.isNaN(n) || n < 1 || n > 2000) errors.feedbackItems[d.id] = "La longitud máxima va de 1 a 2000 caracteres.";
    }
  }
  const keyed = f.feedback.map((d) => ({ key: feedbackKey(d) })).filter((k) => k.key);
  if (!hasUniqueFeedbackKeys(keyed)) {
    errors.feedback = "Dos preguntas de feedback se llaman igual. Cambia el nombre de una para distinguirlas.";
  }
  return errors;
}

export const hasErrors = (e: FormErrors) => Object.keys(e).some((k) => k !== "feedbackItems") || Object.keys(e.feedbackItems).length > 0;

/** `media` se envía tal cual: la API sustituye el campo entero al actualizar. */
export function toInput(f: FormState, media: Exercise["media"]): ExerciseInput {
  const feedbackFields: FeedbackField[] = f.feedback.map((d) => {
    const key = feedbackKey(d);
    const label = d.label.trim();
    if (d.kind === "scale") return { kind: "scale", key, label, min: Number(d.min), max: Number(d.max), minLabel: d.minLabel.trim(), maxLabel: d.maxLabel.trim() };
    if (d.kind === "text") return { kind: "text", key, label, maxLength: Number(d.maxLength) };
    return { kind: "boolean", key, label };
  });
  const goal = f.goal.trim();
  return {
    title: f.title.trim(),
    bodyZone: f.bodyZone.trim(),
    ...(goal ? { goal } : {}),
    difficulty: f.difficulty,
    steps: f.steps.map((s) => s.text.trim()).filter(Boolean),
    commonMistakes: f.mistakes.map((s) => s.text.trim()).filter(Boolean),
    materials: f.materials,
    media,
    feedbackFields,
  };
}

/** Tipo del vídeo por el MIME del navegador o, si viene vacío (pasa con algunos .mov), por la extensión. */
export function videoTypeOf(file: { name: string; type: string }): VideoContentType | null {
  if (file.type in ALLOWED_VIDEO_TYPES) return file.type as VideoContentType;
  if (file.type) return null;
  const ext = file.name.split(".").pop()?.toLowerCase();
  const found = Object.entries(ALLOWED_VIDEO_TYPES).find(([, e]) => e === ext);
  return found ? (found[0] as VideoContentType) : null;
}

export function validateVideoFile(file: { name: string; type: string; size: number }): { ok: true; contentType: VideoContentType } | { ok: false; message: string } {
  const contentType = videoTypeOf(file);
  if (!contentType) return { ok: false, message: "Ese formato no vale. Elige un vídeo .mp4 o .mov." };
  if (file.size < 1) return { ok: false, message: "El fichero está vacío. Elige otro vídeo." };
  if (file.size > MAX_VIDEO_BYTES) return { ok: false, message: `El vídeo pesa demasiado. El máximo son ${MAX_VIDEO_BYTES / 1024 / 1024} MB.` };
  return { ok: true, contentType };
}

export function moveItem<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta;
  if (to < 0 || to >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(to, 0, item!);
  return copy;
}
