import { describe, expect, it } from "vitest";
import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { newId } from "@tartean/domain";
import { authFromEvent, ForbiddenError, requireRole, UnauthorizedError } from "../../src/http/auth.js";

function event(claims: Record<string, unknown>): APIGatewayProxyEventV2WithJWTAuthorizer {
  return { requestContext: { authorizer: { jwt: { claims, scopes: [] } } } } as unknown as APIGatewayProxyEventV2WithJWTAuthorizer;
}

const tenantId = newId("ten");
const professionalId = newId("pro");
const patientId = newId("pat");

describe("authFromEvent", () => {
  it("lee tenant, rol y perfil del token de un profesional", () => {
    const auth = authFromEvent(event({ sub: "u1", "custom:tenantId": tenantId, "custom:role": "profesional", "custom:profileId": professionalId }));
    expect(auth).toEqual({ tenantId, userId: "u1", role: "profesional", profileId: professionalId });
  });

  it("lee un paciente", () => {
    const auth = authFromEvent(event({ sub: "u2", "custom:tenantId": tenantId, "custom:role": "paciente", "custom:profileId": patientId }));
    expect(auth.role).toBe("paciente");
  });

  it.each([
    ["sin tenant", { sub: "u", "custom:role": "profesional", "custom:profileId": professionalId }],
    ["tenant mal formado", { sub: "u", "custom:tenantId": "ten_x#PATIENT", "custom:role": "profesional", "custom:profileId": professionalId }],
    ["sin usuario", { "custom:tenantId": tenantId, "custom:role": "profesional", "custom:profileId": professionalId }],
    ["sin perfil", { sub: "u", "custom:tenantId": tenantId, "custom:role": "profesional" }],
    ["rol desconocido", { sub: "u", "custom:tenantId": tenantId, "custom:role": "superadmin", "custom:profileId": professionalId }],
    ["paciente con perfil de profesional", { sub: "u", "custom:tenantId": tenantId, "custom:role": "paciente", "custom:profileId": professionalId }],
    ["profesional con perfil de paciente", { sub: "u", "custom:tenantId": tenantId, "custom:role": "profesional", "custom:profileId": patientId }],
  ])("rechaza un token %s", (_, claims) => {
    expect(() => authFromEvent(event(claims))).toThrow(UnauthorizedError);
  });
});

describe("requireRole", () => {
  it("deja pasar roles permitidos y bloquea el resto", () => {
    const auth = { tenantId, userId: "u", role: "paciente" as const, profileId: patientId };
    expect(() => requireRole(auth, "paciente")).not.toThrow();
    expect(() => requireRole(auth, "profesional", "admin_clinica")).toThrow(ForbiddenError);
  });
});
