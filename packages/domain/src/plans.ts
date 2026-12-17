import { z } from "zod";
import { PlanItem } from "./entities.js";

const dateRangeOk = (p: { startsOn: string; endsOn?: string }) => !p.endsOn || p.endsOn >= p.startsOn;
const dateRangeIssue = { message: "La fecha de fin no puede ser anterior a la de inicio", path: ["endsOn"] };

/** Lo que envía el profesional al crear o cambiar una pauta: el servidor pone ids, versión, autor y fecha. */
export const PlanBody = z
  .object({
    startsOn: z.string().date(),
    endsOn: z.string().date().optional(),
    items: z.array(PlanItem).min(1).max(30),
  })
  .strict()
  .refine(dateRangeOk, dateRangeIssue);
export type PlanBody = z.infer<typeof PlanBody>;

/** Al crear una versión nueva, el cliente dice sobre qué versión trabajó (control de concurrencia). */
export const PlanVersionBody = z
  .object({
    basedOnVersion: z.number().int().min(1),
    startsOn: z.string().date(),
    endsOn: z.string().date().optional(),
    items: z.array(PlanItem).min(1).max(30),
  })
  .strict()
  .refine(dateRangeOk, dateRangeIssue);
export type PlanVersionBody = z.infer<typeof PlanVersionBody>;

/** Plantilla reutilizable de pauta (sin paciente ni fechas). */
export const PlanTemplate = z.object({
  tenantId: z.string().regex(/^ten_[0-9a-f]{32}$/),
  templateId: z.string().regex(/^tpl_[0-9a-f]{32}$/),
  name: z.string().trim().min(1).max(120),
  description: z.string().max(400).optional(),
  items: z.array(PlanItem).min(1).max(30),
  createdBy: z.string().regex(/^pro_[0-9a-f]{32}$/),
  createdAt: z.string().datetime({ offset: true }),
});
export type PlanTemplate = z.infer<typeof PlanTemplate>;

export const PlanTemplateBody = PlanTemplate.pick({ name: true, description: true, items: true }).strict();
export type PlanTemplateBody = z.infer<typeof PlanTemplateBody>;
