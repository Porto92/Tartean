import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";

export interface AuthContext {
  tenantId: string;
  userId: string;
  role: "profesional" | "admin_clinica" | "paciente";
}

export class UnauthorizedError extends Error {}

/**
 * El tenant SIEMPRE sale del token de Cognito (claim custom:tenantId), nunca del cuerpo
 * ni de la URL de la petición. Es la primera barrera de aislamiento entre clínicas.
 */
export function authFromEvent(event: APIGatewayProxyEventV2WithJWTAuthorizer): AuthContext {
  const claims = event.requestContext.authorizer?.jwt?.claims ?? {};
  const tenantId = claims["custom:tenantId"];
  const userId = claims["sub"];
  const role = claims["custom:role"];
  if (typeof tenantId !== "string" || typeof userId !== "string") {
    throw new UnauthorizedError("Token sin tenant o usuario");
  }
  if (role !== "profesional" && role !== "admin_clinica" && role !== "paciente") {
    throw new UnauthorizedError("Rol desconocido");
  }
  return { tenantId, userId, role };
}
