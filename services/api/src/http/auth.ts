import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { Role } from "@tartean/domain";

export interface AuthContext {
  tenantId: string;
  /** `sub` de Cognito */
  userId: string;
  role: Role;
  /** professionalId o patientId, según el rol */
  profileId: string;
}

export class UnauthorizedError extends Error {}
export class ForbiddenError extends Error {}

const TENANT_ID = /^ten_[0-9a-f]{32}$/;

/**
 * El tenant SIEMPRE sale del token de Cognito (claim custom:tenantId), nunca del cuerpo
 * ni de la URL de la petición. Es la primera barrera de aislamiento entre clínicas.
 * Los atributos custom:* solo los escribe el servidor (el cliente de la app no tiene permiso).
 */
export function authFromEvent(event: APIGatewayProxyEventV2WithJWTAuthorizer): AuthContext {
  const claims = event.requestContext.authorizer?.jwt?.claims ?? {};
  const tenantId = claims["custom:tenantId"];
  const userId = claims["sub"];
  const profileId = claims["custom:profileId"];
  const role = Role.safeParse(claims["custom:role"]);
  if (typeof tenantId !== "string" || !TENANT_ID.test(tenantId)) throw new UnauthorizedError("Token sin tenant válido");
  if (typeof userId !== "string" || userId.length === 0) throw new UnauthorizedError("Token sin usuario");
  if (typeof profileId !== "string" || profileId.length === 0) throw new UnauthorizedError("Token sin perfil");
  if (!role.success) throw new UnauthorizedError("Rol desconocido");
  const expectedPrefix = role.data === "paciente" ? "pat_" : "pro_";
  if (!profileId.startsWith(expectedPrefix)) throw new UnauthorizedError("Perfil incoherente con el rol");
  return { tenantId, userId, role: role.data, profileId };
}

export function requireRole(auth: AuthContext, ...roles: Role[]): void {
  if (!roles.includes(auth.role)) throw new ForbiddenError("Rol sin permiso para esta acción");
}
