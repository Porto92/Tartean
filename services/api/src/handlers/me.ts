import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import type { Patient, Professional, Tenant } from "@tartean/domain";
import { createDocumentClient, tableName } from "../data/client.js";
import { PatientsRepository, type PatientsStore } from "../data/patients-repository.js";
import { TenantsRepository } from "../data/tenants-repository.js";
import { authFromEvent } from "../http/auth.js";
import { handleErrors } from "../http/handle.js";
import { json } from "../http/response.js";

export interface MeDeps {
  tenants: { getTenant(tenantId: string): Promise<Tenant | undefined>; getProfessional(tenantId: string, id: string): Promise<Professional | undefined> };
  patients: Pick<PatientsStore, "get" | "activate">;
}

/**
 * GET /me: quién soy, en qué consulta y con qué rol.
 *
 * Para un paciente, además repara la activación: si inicia sesión (tiene cuenta) pero sigue
 * en "invitado" porque falló el paso de activar al aceptar la invitación, se activa aquí.
 */
export function makeMeHandler(deps: MeDeps) {
  return (event: APIGatewayProxyEventV2WithJWTAuthorizer) =>
    handleErrors(async () => {
      const auth = authFromEvent(event);
      const tenant = await deps.tenants.getTenant(auth.tenantId);

      let professional: Professional | undefined;
      let patient: Patient | undefined;
      if (auth.role === "paciente") {
        patient = await deps.patients.get(auth.tenantId, auth.profileId);
        if (patient?.status === "invitado" && (await deps.patients.activate(auth.tenantId, auth.profileId))) {
          patient = { ...patient, status: "activo" };
        }
      } else {
        professional = await deps.tenants.getProfessional(auth.tenantId, auth.profileId);
      }

      return json(200, {
        userId: auth.userId,
        role: auth.role,
        profileId: auth.profileId,
        tenant: tenant ? { tenantId: tenant.tenantId, name: tenant.name, plan: tenant.plan } : { tenantId: auth.tenantId },
        ...(professional ? { professional: { name: professional.name, specialty: professional.specialty } } : {}),
        ...(patient ? { patient: { name: patient.name, status: patient.status } } : {}),
      });
    });
}

let cached: ReturnType<typeof makeMeHandler> | undefined;
export const handler = (event: APIGatewayProxyEventV2WithJWTAuthorizer) => {
  if (!cached) {
    const db = createDocumentClient();
    cached = makeMeHandler({ tenants: new TenantsRepository(db, tableName()), patients: new PatientsRepository(db, tableName()) });
  }
  return cached(event);
};
