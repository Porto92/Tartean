import { INVITATION_TTL_DAYS, newId, type Invitation } from "@tartean/domain";
import type { InvitationsStore } from "../data/invitations-repository.js";
import { InvitationNotPendingError } from "../data/invitations-repository.js";
import type { IdentityProvider } from "./identity-provider.js";
import { decodeInvitationToken, encodeInvitationToken, generateSecret, hashSecret, secretMatches } from "./invitation-token.js";

/**
 * Motivo por el que no se puede usar una invitación. Al cliente solo se le dice
 * "invalida" o "caducada"/"usada" cuando el token es auténtico; nunca se revela si existe
 * una invitación con un token falso.
 */
export type InvitationProblem = "invalida" | "caducada" | "usada" | "revocada";

export class InvitationError extends Error {
  constructor(readonly problem: InvitationProblem) {
    super(`Invitación ${problem}`);
  }
}

export interface Clock {
  now(): Date;
}
const systemClock: Clock = { now: () => new Date() };

/** Paso opcional tras crear la cuenta (p. ej. marcar al paciente como activo). */
export interface OnInvitationAccepted {
  onAccepted(invitation: { tenantId: string; patientId: string }): Promise<void>;
}

export class InvitationService {
  constructor(
    private readonly store: InvitationsStore,
    private readonly identity: IdentityProvider,
    private readonly clock: Clock = systemClock,
    private readonly hooks?: OnInvitationAccepted,
  ) {}

  /**
   * Prepara una invitación sin guardarla. Sirve para el alta atómica de paciente + invitación;
   * el token solo existe en la respuesta (en la base de datos va su hash).
   */
  prepare(input: { tenantId: string; patientId: string; email: string; createdBy: string }) {
    const now = this.clock.now();
    const secret = generateSecret();
    const invitation: Invitation = {
      tenantId: input.tenantId,
      invitationId: newId("inv"),
      patientId: input.patientId,
      email: input.email.toLowerCase(),
      secretHash: hashSecret(secret),
      status: "pendiente",
      createdBy: input.createdBy,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + INVITATION_TTL_DAYS * 24 * 3600 * 1000).toISOString(),
    };
    const token = encodeInvitationToken({ tenantId: invitation.tenantId, invitationId: invitation.invitationId, secret });
    return { invitation, response: { invitationId: invitation.invitationId, expiresAt: invitation.expiresAt, token } };
  }

  /**
   * Crea una invitación nueva y revoca las pendientes anteriores del mismo paciente:
   * solo el último enlace enviado sirve. Devuelve el token (solo se muestra una vez).
   */
  async create(input: { tenantId: string; patientId: string; email: string; createdBy: string }) {
    const { invitation, response } = this.prepare(input);
    await this.store.create(invitation);
    await this.store.revokePendingForPatient(invitation.tenantId, invitation.patientId, invitation.invitationId);
    return response;
  }

  /** Comprueba el token y crea la cuenta del paciente con su contraseña. */
  async accept(token: string, password: string): Promise<{ email: string }> {
    const decoded = decodeInvitationToken(token);
    if (!decoded) throw new InvitationError("invalida");
    const invitation = await this.store.get(decoded.tenantId, decoded.invitationId);
    if (!invitation || !secretMatches(decoded.secret, invitation.secretHash)) throw new InvitationError("invalida");
    if (invitation.status !== "pendiente") throw new InvitationError(invitation.status);
    if (new Date(invitation.expiresAt).getTime() <= this.clock.now().getTime()) throw new InvitationError("caducada");

    // Primero se reserva la invitación (condicional) y después se crea la cuenta:
    // dos peticiones simultáneas con el mismo token no pueden crear dos cuentas.
    try {
      await this.store.markUsed(invitation.tenantId, invitation.invitationId, this.clock.now().toISOString());
    } catch (err) {
      if (err instanceof InvitationNotPendingError) throw new InvitationError("usada");
      throw err;
    }
    try {
      await this.identity.createIdentity({
        email: invitation.email,
        tenantId: invitation.tenantId,
        role: "paciente",
        profileId: invitation.patientId,
        password,
      });
    } catch (err) {
      // Si la cuenta no se pudo crear (contraseña rechazada, fallo de Cognito…),
      // la invitación vuelve a quedar disponible para reintentar.
      await this.store.release(invitation.tenantId, invitation.invitationId);
      throw err;
    }
    // La cuenta ya existe: si activar al paciente falla, no se deshace nada ni se hace fallar al paciente
    // (no podría reintentar: la invitación ya está usada). Queda registrado para repararlo.
    try {
      await this.hooks?.onAccepted({ tenantId: invitation.tenantId, patientId: invitation.patientId });
    } catch (err) {
      console.error("No se pudo activar al paciente tras aceptar la invitación", err);
    }
    return { email: invitation.email };
  }
}
