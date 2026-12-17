import { z } from "zod";

const isoDate = z.string().datetime({ offset: true });
const id = (prefix: string) => z.string().regex(new RegExp(`^${prefix}_[0-9a-f]{32}$`));

/** Consulta o clínica. Todo dato clínico pertenece a un tenant y nunca sale de él. */
export const Tenant = z.object({
  tenantId: id("ten"),
  name: z.string().min(1).max(120),
  plan: z.enum(["basico", "profesional", "clinica"]),
  createdAt: isoDate,
});
export type Tenant = z.infer<typeof Tenant>;

export const Professional = z.object({
  tenantId: id("ten"),
  professionalId: id("pro"),
  name: z.string().min(1).max(120),
  email: z.string().email(),
  specialty: z.enum(["fisioterapia", "psicologia"]),
  role: z.enum(["profesional", "admin_clinica"]),
  createdAt: isoDate,
});
export type Professional = z.infer<typeof Professional>;

export const Patient = z.object({
  tenantId: id("ten"),
  patientId: id("pat"),
  name: z.string().min(1).max(120),
  email: z.string().email().optional(),
  birthYear: z.number().int().min(1900).max(2100).optional(),
  /** El MVP solo trabaja con datos ficticios: se marca explícitamente. */
  fictitious: z.boolean(),
  status: z.enum(["invitado", "activo", "alta"]),
  createdAt: isoDate,
  /** Fecha del alta clínica (la primera, aunque se repita la operación). */
  dischargedAt: isoDate.optional(),
});
export type Patient = z.infer<typeof Patient>;

/** Material de un catálogo común, para que el paciente lo prepare antes de empezar. */
export const Material = z.enum([
  "esterilla",
  "banda_elastica",
  "fitball",
  "silla",
  "mancuernas",
  "toalla",
  "pared",
  "ninguno",
]);
export type Material = z.infer<typeof Material>;

/** Qué feedback se pide tras el ejercicio: configurable por el profesional. */
export const FeedbackField = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("scale"), key: z.string(), label: z.string(), min: z.number().int(), max: z.number().int(), minLabel: z.string(), maxLabel: z.string() }),
  z.object({ kind: z.literal("boolean"), key: z.string(), label: z.string() }),
  z.object({ kind: z.literal("text"), key: z.string(), label: z.string(), maxLength: z.number().int().max(2000) }),
]);
export type FeedbackField = z.infer<typeof FeedbackField>;

/** El contenido visual va separado de los metadatos: hoy vídeo, mañana animación 2D o 3D. */
export const ExerciseMedia = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("video"), key: z.string(), durationSeconds: z.number().int().positive() }),
  z.object({ kind: z.literal("animation2d"), key: z.string() }),
  z.object({ kind: z.literal("model3d"), gltfKey: z.string(), usdzKey: z.string() }),
]);
export type ExerciseMedia = z.infer<typeof ExerciseMedia>;

/** Tenant reservado del catálogo común: de solo lectura vía API, lo mantiene el script de administración. */
export const CATALOG_TENANT_ID = "ten_00000000000000000000000000000000";

/** Dentro de un ejercicio, cada campo de feedback necesita una clave propia: las respuestas se guardan por clave. */
export function hasUniqueFeedbackKeys(fields: ReadonlyArray<{ key: string }>): boolean {
  return new Set(fields.map((f) => f.key)).size === fields.length;
}
export const uniqueFeedbackKeysIssue = {
  message: "Las claves de feedbackFields deben ser únicas dentro del ejercicio",
  path: ["feedbackFields"],
};

/** Forma base (sin refinamientos) para poder derivar esquemas con omit/pick. */
export const ExerciseShape = z.object({
  tenantId: id("ten"),
  exerciseId: id("exe"),
  title: z.string().min(1).max(120),
  bodyZone: z.string().min(1).max(60),
  goal: z.string().max(120).optional(),
  difficulty: z.enum(["baja", "media", "alta"]),
  steps: z.array(z.string().min(1).max(400)).min(1).max(20),
  commonMistakes: z.array(z.string().max(400)).max(10).default([]),
  materials: z.array(Material).min(1),
  media: z.array(ExerciseMedia).default([]),
  feedbackFields: z.array(FeedbackField).default([]),
  /** Archivar no borra: el ejercicio puede estar en pautas antiguas. */
  archived: z.boolean().default(false),
  createdBy: id("pro"),
  createdAt: isoDate,
  updatedAt: isoDate,
});
export const Exercise = ExerciseShape.refine((e) => hasUniqueFeedbackKeys(e.feedbackFields), uniqueFeedbackKeysIssue);
export type Exercise = z.infer<typeof Exercise>;

export const PlanItem = z.object({
  exerciseId: id("exe"),
  sets: z.number().int().min(1).max(20),
  reps: z.number().int().min(1).max(200).optional(),
  holdSeconds: z.number().int().min(1).max(600).optional(),
  side: z.enum(["izquierdo", "derecho", "ambos"]).optional(),
  /** Días de la semana, 1 = lunes … 7 = domingo */
  weekdays: z.array(z.number().int().min(1).max(7)).min(1),
  notes: z.string().max(400).optional(),
});
export type PlanItem = z.infer<typeof PlanItem>;

/** Pauta: versionada. Un cambio crea una versión nueva; nunca se sobrescribe. */
export const Plan = z.object({
  tenantId: id("ten"),
  patientId: id("pat"),
  planId: id("pla"),
  version: z.number().int().min(1),
  startsOn: z.string().date(),
  endsOn: z.string().date().optional(),
  items: z.array(PlanItem).min(1),
  createdBy: id("pro"),
  createdAt: isoDate,
});
export type Plan = z.infer<typeof Plan>;

export const FeedbackEntry = z.object({
  tenantId: id("ten"),
  patientId: id("pat"),
  feedbackId: id("fbk"),
  planId: id("pla"),
  exerciseId: id("exe"),
  completed: z.boolean(),
  setsDone: z.number().int().min(0).max(20).optional(),
  answers: z.record(z.string(), z.union([z.number(), z.boolean(), z.string().max(2000)])),
  recordedAt: isoDate,
});
export type FeedbackEntry = z.infer<typeof FeedbackEntry>;
