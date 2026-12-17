/**
 * Alta de una consulta (tenant) y su primer profesional.
 * En el MVP no hay registro público: las consultas se dan de alta con este script.
 *
 * Uso:
 *   TARTEAN_TABLE=tartean-dev TARTEAN_USER_POOL_ID=eu-south-2_xxx \
 *   npx tsx services/api/scripts/create-tenant.ts \
 *     --consulta "Fisio Demo" --nombre "Ane Demo" --email ane@example.com [--plan basico]
 *
 * Cognito envía al profesional una contraseña temporal por email.
 */
import { parseArgs } from "node:util";
import { newId, Professional, Tenant } from "@tartean/domain";
import { CognitoIdentityProvider } from "../src/auth/cognito-identity-provider.js";
import { createDocumentClient, tableName } from "../src/data/client.js";
import { TenantsRepository } from "../src/data/tenants-repository.js";

const { values } = parseArgs({
  options: {
    consulta: { type: "string" },
    nombre: { type: "string" },
    email: { type: "string" },
    plan: { type: "string", default: "basico" },
    especialidad: { type: "string", default: "fisioterapia" },
  },
});

async function main() {
  const userPoolId = process.env.TARTEAN_USER_POOL_ID;
  if (!userPoolId) throw new Error("Falta TARTEAN_USER_POOL_ID");
  if (!values.consulta || !values.nombre || !values.email) {
    throw new Error("Faltan argumentos: --consulta, --nombre y --email son obligatorios");
  }
  const now = new Date().toISOString();
  const tenant = Tenant.parse({ tenantId: newId("ten"), name: values.consulta, plan: values.plan, createdAt: now });
  const professional = Professional.parse({
    tenantId: tenant.tenantId,
    professionalId: newId("pro"),
    name: values.nombre,
    email: values.email.toLowerCase(),
    specialty: values.especialidad,
    role: "admin_clinica",
    createdAt: now,
  });

  await new TenantsRepository(createDocumentClient(), tableName()).createWithFirstProfessional(tenant, professional);
  await new CognitoIdentityProvider(userPoolId).createIdentity({
    email: professional.email,
    name: professional.name,
    tenantId: tenant.tenantId,
    role: professional.role,
    profileId: professional.professionalId,
  });
  console.log(JSON.stringify({ tenantId: tenant.tenantId, professionalId: professional.professionalId }, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
