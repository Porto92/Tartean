import { z } from "zod";
import { Patient } from "./entities.js";

export const PatientStatus = Patient.shape.status;
export type PatientStatus = z.infer<typeof PatientStatus>;

export const PatientId = z.string().regex(/^pat_[0-9a-f]{32}$/, "Identificador de paciente no válido");

/** Alta de paciente: el servidor pone tenant, id, estado y fecha. */
export const CreatePatientBody = z
  .object({
    name: z.string().trim().min(1).max(120),
    // El email es obligatorio al crear: la invitación se envía a esa dirección.
    email: z.string().trim().email().max(254),
    birthYear: z.number().int().min(1900).max(2100).optional(),
    fictitious: z.boolean().default(false),
  })
  .strict();
export type CreatePatientBody = z.infer<typeof CreatePatientBody>;

/** Solo datos de contacto. Cualquier otro campo (estado, tenant…) es un error, no se ignora. */
export const UpdatePatientBody = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    email: z.string().trim().email().max(254).optional(),
    birthYear: z.number().int().min(1900).max(2100).optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: "Indica al menos un campo que cambiar" });
export type UpdatePatientBody = z.infer<typeof UpdatePatientBody>;

export const ListPatientsQuery = z.object({
  status: PatientStatus.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(500).optional(),
});
export type ListPatientsQuery = z.infer<typeof ListPatientsQuery>;
