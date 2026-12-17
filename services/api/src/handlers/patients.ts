import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { z } from "zod";
import { CreatePatientBody, ListPatientsQuery, newId, Patient, PatientId, UpdatePatientBody } from "@tartean/domain";
import { InvitationService } from "../auth/invitation-service.js";
import { createDocumentClient, tableName } from "../data/client.js";
import { InvitationsRepository } from "../data/invitations-repository.js";
import { PatientsRepository, type PatientsStore } from "../data/patients-repository.js";
import { CognitoIdentityProvider } from "../auth/cognito-identity-provider.js";
import { authFromEvent, ForbiddenError } from "../http/auth.js";
import { handleErrors, parseJsonBody } from "../http/handle.js";
import { json, problem } from "../http/response.js";

export type InvitationsPort = Pick<InvitationService, "create" | "prepare">;

export interface PatientsHandlerOptions {
  /** Mientras sea true (TARTEAN_FICTITIOUS_ONLY=true) no se crean pacientes sin `fictitious: true`. */
  fictitiousOnly: boolean;
  clock?: () => Date;
}

const encodeCursor = (patientId: string | undefined) =>
  patientId ? Buffer.from(JSON.stringify({ p: patientId })).toString("base64url") : undefined;

/** El cursor solo lleva el id del último paciente; la clave completa la reconstruye el repositorio con el tenant del token. */
function decodeCursor(raw: string): string {
  try {
    const value: unknown = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    const parsed = z.object({ p: PatientId }).strict().safeParse(value);
    if (parsed.success) return parsed.data.p;
  } catch {
    // cae al error de abajo
  }
  throw new z.ZodError([{ code: "custom", path: ["cursor"], message: "Cursor no válido" }]);
}

const notFound = () => problem(404, "Paciente no encontrado");

export function makeHandler(patients: PatientsStore, invitations: InvitationsPort, options: PatientsHandlerOptions) {
  const now = options.clock ?? (() => new Date());
  return (event: APIGatewayProxyEventV2WithJWTAuthorizer) =>
    handleErrors(async () => {
      // El tenant sale SIEMPRE del token.
      const auth = authFromEvent(event);
      const routeKey = event.routeKey;

      if (auth.role === "paciente") {
        // Un paciente solo puede leer su propia ficha.
        if (routeKey !== "GET /patients/{id}") throw new ForbiddenError("Los pacientes solo pueden ver su ficha");
        const id = PatientId.parse(event.pathParameters?.id);
        if (id !== auth.profileId) throw new ForbiddenError("Solo puedes ver tu propia ficha");
        const own = await patients.get(auth.tenantId, id);
        return own ? json(200, own) : notFound();
      }

      if (routeKey === "POST /patients") {
        const body = CreatePatientBody.parse(parseJsonBody(event.body));
        if (options.fictitiousOnly && body.fictitious !== true) {
          return problem(400, "Por ahora solo se admiten pacientes ficticios: envía fictitious: true");
        }
        const patient = Patient.parse({
          tenantId: auth.tenantId,
          patientId: newId("pat"),
          name: body.name,
          email: body.email.toLowerCase(),
          birthYear: body.birthYear,
          fictitious: body.fictitious,
          status: "invitado",
          createdAt: now().toISOString(),
        });
        // Paciente e invitación se guardan juntos: nunca queda un "invitado" sin invitación.
        // El token de invitación se devuelve aquí, una sola vez.
        const { invitation: stored, response: invitation } = invitations.prepare({
          tenantId: auth.tenantId,
          patientId: patient.patientId,
          email: body.email,
          createdBy: auth.profileId,
        });
        await patients.createWithInvitation(patient, stored);
        return json(201, { patient, invitation });
      }

      if (routeKey === "GET /patients") {
        const query = ListPatientsQuery.parse(event.queryStringParameters ?? {});
        const page = await patients.list(auth.tenantId, {
          limit: query.limit,
          status: query.status,
          after: query.cursor ? decodeCursor(query.cursor) : undefined,
        });
        return json(200, { items: page.items, cursor: encodeCursor(page.lastPatientId) });
      }

      if (!["GET /patients/{id}", "PATCH /patients/{id}", "POST /patients/{id}/discharge", "POST /patients/{id}/invitations"].includes(routeKey)) {
        return problem(405, "Método no permitido");
      }

      // Rutas con {id}: un paciente de otro tenant o inexistente da 404 (no 403).
      const id = PatientId.parse(event.pathParameters?.id);
      const patient = await patients.get(auth.tenantId, id);
      if (!patient) return notFound();

      if (routeKey === "GET /patients/{id}") return json(200, patient);

      if (routeKey === "PATCH /patients/{id}") {
        const body = UpdatePatientBody.parse(parseJsonBody(event.body));
        // Con la cuenta ya creada, el email es el de acceso: cambiarlo aquí no lo cambiaría en Cognito.
        if (body.email !== undefined && patient.status !== "invitado") {
          return problem(409, "El email solo se puede cambiar mientras el paciente no haya aceptado la invitación");
        }
        const updated = await patients.updateContact(auth.tenantId, id, { ...body, email: body.email?.toLowerCase() });
        return updated ? json(200, updated) : notFound();
      }

      if (routeKey === "POST /patients/{id}/discharge") {
        const updated = await patients.discharge(auth.tenantId, id, now().toISOString());
        return updated ? json(200, updated) : notFound();
      }

      // POST /patients/{id}/invitations — reenviar invitación
      if (patient.status !== "invitado") return problem(409, "Solo se puede reenviar la invitación a un paciente en estado invitado");
      if (!patient.email) return problem(409, "El paciente no tiene email");
      const invitation = await invitations.create({
        tenantId: auth.tenantId,
        patientId: id,
        email: patient.email,
        createdBy: auth.profileId,
      });
      return json(201, { invitation });
    });
}

/** Las dependencias se crean en la primera petición: así el módulo se puede importar sin variables de entorno. */
let cached: ReturnType<typeof makeHandler> | undefined;
export const handler = (event: APIGatewayProxyEventV2WithJWTAuthorizer) => {
  if (!cached) {
    const userPoolId = process.env.TARTEAN_USER_POOL_ID;
    if (!userPoolId) throw new Error("Falta TARTEAN_USER_POOL_ID");
    const db = createDocumentClient();
    cached = makeHandler(
      new PatientsRepository(db, tableName()),
      new InvitationService(new InvitationsRepository(db, tableName()), new CognitoIdentityProvider(userPoolId)),
      { fictitiousOnly: process.env.TARTEAN_FICTITIOUS_ONLY === "true" },
    );
  }
  return cached(event);
};
