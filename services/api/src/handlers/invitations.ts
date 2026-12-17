import type { APIGatewayProxyEventV2, APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { AcceptInvitationBody, CreateInvitationBody } from "@tartean/domain";
import { CognitoIdentityProvider } from "../auth/cognito-identity-provider.js";
import { IdentityAlreadyExistsError, InvalidPasswordError } from "../auth/identity-provider.js";
import { InvitationError, InvitationService } from "../auth/invitation-service.js";
import { createDocumentClient, tableName } from "../data/client.js";
import { InvitationsRepository } from "../data/invitations-repository.js";
import { PatientsRepository } from "../data/patients-repository.js";
import { authFromEvent, requireRole } from "../http/auth.js";
import { handleErrors, parseJsonBody } from "../http/handle.js";
import { json, problem } from "../http/response.js";

function service() {
  const userPoolId = process.env.TARTEAN_USER_POOL_ID;
  if (!userPoolId) throw new Error("Falta TARTEAN_USER_POOL_ID");
  const patients = new PatientsRepository(createDocumentClient(), tableName());
  return new InvitationService(
    new InvitationsRepository(createDocumentClient(), tableName()),
    new CognitoIdentityProvider(userPoolId),
    undefined,
    // Al aceptar la invitación el paciente pasa de "invitado" a "activo".
    { onAccepted: async ({ tenantId, patientId }) => void (await patients.activate(tenantId, patientId)) },
  );
}
const invitations = service();
const patientsRepo = new PatientsRepository(createDocumentClient(), tableName());

/** POST /invitations — el profesional invita a un paciente de su consulta. */
export const create = (event: APIGatewayProxyEventV2WithJWTAuthorizer) =>
  handleErrors(async () => {
    const auth = authFromEvent(event);
    requireRole(auth, "profesional", "admin_clinica");
    const body = CreateInvitationBody.parse(parseJsonBody(event.body));
    // El paciente debe existir en el tenant del token; si es de otro tenant, 404 (no se revela que existe).
    if (!(await patientsRepo.get(auth.tenantId, body.patientId))) return problem(404, "Paciente no encontrado");
    const res = await invitations.create({ ...body, tenantId: auth.tenantId, createdBy: auth.profileId });
    return json(201, res);
  });

/**
 * POST /invitations/accept — ruta pública: el paciente aún no tiene cuenta.
 * Los mensajes no distinguen entre token falso e invitación inexistente.
 */
export const accept = (event: APIGatewayProxyEventV2) =>
  handleErrors(async () => {
    const body = AcceptInvitationBody.parse(parseJsonBody(event.body));
    try {
      const res = await invitations.accept(body.token, body.password);
      return json(201, { email: res.email });
    } catch (err) {
      if (err instanceof InvitationError) {
        const status = err.problem === "invalida" ? 400 : 410;
        const title = {
          invalida: "El enlace de invitación no es válido",
          caducada: "La invitación ha caducado. Pide a tu fisioterapeuta que te envíe otra.",
          usada: "Esta invitación ya se ha usado. Inicia sesión con tu email.",
          revocada: "Este enlace ya no sirve porque tu fisioterapeuta te envió uno más reciente. Usa el último que recibiste.",
        }[err.problem];
        return problem(status, title);
      }
      if (err instanceof IdentityAlreadyExistsError) return problem(409, "Ya existe una cuenta con este email. Inicia sesión.");
      if (err instanceof InvalidPasswordError) return problem(400, "La contraseña no cumple los requisitos");
      throw err;
    }
  });
