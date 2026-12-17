/**
 * Diseño de tabla única en DynamoDB.
 *
 * Regla de oro del multitenant: TODA clave de partición empieza por TENANT#<tenantId>.
 * Así se puede limitar el acceso por IAM con la condición dynamodb:LeadingKeys
 * y una consulta nunca puede devolver datos de otra consulta o clínica.
 *
 * | Entidad    | PK                    | SK                                   | GSI1PK                       | GSI1SK            |
 * |------------|-----------------------|--------------------------------------|------------------------------|-------------------|
 * | Tenant     | TENANT#t              | META                                 |                              |                   |
 * | Profesional| TENANT#t              | PROFESSIONAL#pro                     |                              |                   |
 * | Invitación | TENANT#t              | INVITATION#inv                       |                              |                   |
 * | Paciente   | TENANT#t              | PATIENT#p                            |                              |                   |
 * | Ejercicio  | TENANT#t              | EXERCISE#e                           | TENANT#t#ZONE#<zona>         | EXERCISE#e        |
 * | Pauta      | TENANT#t#PATIENT#p    | PLAN#pl#V#<versión 6 dígitos>        |                              |                   |
 * | Feedback   | TENANT#t#PATIENT#p    | FEEDBACK#<fecha ISO>#f               | TENANT#t#EXERCISE#e          | FEEDBACK#<fecha>  |
 * | Auditoría  | TENANT#t#AUDIT#<día>  | <fecha ISO>#<id>                     |                              |                   |
 */

const SEP = "#";

function assertSafe(part: string, label: string): string {
  if (!part || part.includes(SEP)) {
    throw new Error(`Valor no válido para ${label}: no puede estar vacío ni contener "${SEP}"`);
  }
  return part;
}

export const tenantPk = (tenantId: string) => `TENANT${SEP}${assertSafe(tenantId, "tenantId")}`;

export const tenantMetaKey = (tenantId: string) => ({
  PK: tenantPk(tenantId),
  SK: "META",
});

export const professionalKey = (tenantId: string, professionalId: string) => ({
  PK: tenantPk(tenantId),
  SK: `PROFESSIONAL${SEP}${assertSafe(professionalId, "professionalId")}`,
});

export const invitationKey = (tenantId: string, invitationId: string) => ({
  PK: tenantPk(tenantId),
  SK: `INVITATION${SEP}${assertSafe(invitationId, "invitationId")}`,
});

export const patientKey = (tenantId: string, patientId: string) => ({
  PK: tenantPk(tenantId),
  SK: `PATIENT${SEP}${assertSafe(patientId, "patientId")}`,
});

export const exerciseKey = (tenantId: string, exerciseId: string) => ({
  PK: tenantPk(tenantId),
  SK: `EXERCISE${SEP}${assertSafe(exerciseId, "exerciseId")}`,
});

export const exerciseZonePk = (tenantId: string, bodyZone: string) =>
  `${tenantPk(tenantId)}${SEP}ZONE${SEP}${assertSafe(normalizeZone(bodyZone), "bodyZone")}`;

export const exerciseZoneIndex = (tenantId: string, bodyZone: string, exerciseId: string) => ({
  GSI1PK: exerciseZonePk(tenantId, bodyZone),
  GSI1SK: `EXERCISE${SEP}${assertSafe(exerciseId, "exerciseId")}`,
});

export const patientPk = (tenantId: string, patientId: string) =>
  `${tenantPk(tenantId)}${SEP}PATIENT${SEP}${assertSafe(patientId, "patientId")}`;

export const planKey = (tenantId: string, patientId: string, planId: string, version: number) => {
  if (!Number.isInteger(version) || version < 1 || version > 999_999) throw new Error("Versión de pauta fuera de rango");
  return {
    PK: patientPk(tenantId, patientId),
    SK: `PLAN${SEP}${assertSafe(planId, "planId")}${SEP}V${SEP}${String(version).padStart(6, "0")}`,
  };
};

export const feedbackKey = (tenantId: string, patientId: string, recordedAt: string, feedbackId: string) => ({
  PK: patientPk(tenantId, patientId),
  SK: `FEEDBACK${SEP}${assertSafe(recordedAt, "recordedAt")}${SEP}${assertSafe(feedbackId, "feedbackId")}`,
});

export const auditKey = (tenantId: string, at: string, eventId: string) => ({
  PK: `${tenantPk(tenantId)}${SEP}AUDIT${SEP}${at.slice(0, 10)}`,
  SK: `${at}${SEP}${assertSafe(eventId, "eventId")}`,
});

export function normalizeZone(zone: string): string {
  return zone
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
}

/** Puntero a la versión vigente de la pauta de un paciente (una pauta activa por paciente). */
export const currentPlanKey = (tenantId: string, patientId: string) => ({
  PK: patientPk(tenantId, patientId),
  SK: "PLAN_CURRENT",
});

/** Prefijo de SK para listar las versiones de una pauta en orden. */
export const planVersionsPrefix = (planId: string) => `PLAN${SEP}${assertSafe(planId, "planId")}${SEP}V${SEP}`;

export const planTemplateKey = (tenantId: string, templateId: string) => ({
  PK: tenantPk(tenantId),
  SK: `PLAN_TEMPLATE${SEP}${assertSafe(templateId, "templateId")}`,
});

export const PLAN_TEMPLATE_PREFIX = `PLAN_TEMPLATE${SEP}`;

/** Índice para encontrar las invitaciones de un paciente (y revocar las anteriores al reenviar). */
export const invitationPatientIndex = (tenantId: string, patientId: string, invitationId: string) => ({
  GSI1PK: `${patientPk(tenantId, patientId)}${SEP}INVITATIONS`,
  GSI1SK: `INVITATION${SEP}${assertSafe(invitationId, "invitationId")}`,
});

/** Marca de idempotencia de un registro de ejecución (clientRequestId del cliente). */
export const executionRequestKey = (tenantId: string, patientId: string, clientRequestId: string) => ({
  PK: patientPk(tenantId, patientId),
  SK: `EXECUTION_REQUEST${SEP}${assertSafe(clientRequestId, "clientRequestId")}`,
});

/** Límite de rango para consultar ejecuciones por instante (`FEEDBACK#<iso>`). */
export const feedbackSkAt = (iso: string) => `FEEDBACK${SEP}${assertSafe(iso, "instant")}`;
