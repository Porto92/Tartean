import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { createDocumentClient, tableName } from "../data/client.js";
import { TenantsRepository } from "../data/tenants-repository.js";
import { authFromEvent } from "../http/auth.js";
import { handleErrors } from "../http/handle.js";
import { json } from "../http/response.js";

const tenants = new TenantsRepository(createDocumentClient(), tableName());

/** GET /me: quién soy, en qué consulta y con qué rol. */
export const handler = (event: APIGatewayProxyEventV2WithJWTAuthorizer) =>
  handleErrors(async () => {
    const auth = authFromEvent(event);
    const tenant = await tenants.getTenant(auth.tenantId);
    const professional =
      auth.role === "paciente" ? undefined : await tenants.getProfessional(auth.tenantId, auth.profileId);
    return json(200, {
      userId: auth.userId,
      role: auth.role,
      profileId: auth.profileId,
      tenant: tenant ? { tenantId: tenant.tenantId, name: tenant.name, plan: tenant.plan } : { tenantId: auth.tenantId },
      ...(professional ? { professional: { name: professional.name, specialty: professional.specialty } } : {}),
    });
  });
