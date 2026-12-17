import { z } from "zod";

export const Role = z.enum(["profesional", "admin_clinica", "paciente"]);
export type Role = z.infer<typeof Role>;

/** Días que dura una invitación de paciente antes de caducar. */
export const INVITATION_TTL_DAYS = 7;

/**
 * Invitación para que un paciente active su cuenta.
 * Solo se guarda el hash del secreto: con la base de datos no se puede activar ninguna cuenta.
 */
export const Invitation = z.object({
  tenantId: z.string().regex(/^ten_[0-9a-f]{32}$/),
  invitationId: z.string().regex(/^inv_[0-9a-f]{32}$/),
  patientId: z.string().regex(/^pat_[0-9a-f]{32}$/),
  email: z.string().email(),
  secretHash: z.string().regex(/^[0-9a-f]{64}$/),
  status: z.enum(["pendiente", "usada", "revocada"]),
  createdBy: z.string().min(1),
  createdAt: z.string().datetime({ offset: true }),
  expiresAt: z.string().datetime({ offset: true }),
  usedAt: z.string().datetime({ offset: true }).optional(),
});
export type Invitation = z.infer<typeof Invitation>;

/** Contraseña mínima, alineada con la política del user pool de Cognito. */
export const Password = z
  .string()
  .min(12, "La contraseña debe tener al menos 12 caracteres")
  .max(256)
  .regex(/[a-z]/, "Incluye al menos una letra minúscula")
  .regex(/[A-Z]/, "Incluye al menos una letra mayúscula")
  .regex(/[0-9]/, "Incluye al menos un número");

export const AcceptInvitationBody = z.object({
  token: z.string().min(10).max(512),
  password: Password,
});
export type AcceptInvitationBody = z.infer<typeof AcceptInvitationBody>;

export const CreateInvitationBody = z.object({
  patientId: z.string().regex(/^pat_[0-9a-f]{32}$/),
  email: z.string().email(),
});
export type CreateInvitationBody = z.infer<typeof CreateInvitationBody>;
