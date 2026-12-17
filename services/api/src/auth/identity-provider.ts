import type { Role } from "@tartean/domain";

export interface NewIdentity {
  email: string;
  name?: string;
  tenantId: string;
  role: Role;
  profileId: string;
  /** Si se indica, se fija como definitiva (activación de paciente). Si no, Cognito envía una temporal por email. */
  password?: string;
}

export class IdentityAlreadyExistsError extends Error {}
export class InvalidPasswordError extends Error {}

/**
 * Proveedor de identidad. La implementación real es Cognito; los tests usan una falsa.
 * Separarlo permite probar la lógica de invitaciones sin AWS.
 */
export interface IdentityProvider {
  createIdentity(identity: NewIdentity): Promise<{ userId: string }>;
}
