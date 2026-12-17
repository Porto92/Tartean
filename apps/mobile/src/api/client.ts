import { config } from "../config";

export type ActivationErrorKind = "invalid-link" | "invalid-password" | "exists" | "expired" | "used" | "offline" | "server";

/** Error de activación ya traducido: `message` es texto para el paciente, en castellano y sin culpabilizar. */
export class ActivationError extends Error {
  constructor(
    readonly kind: ActivationErrorKind,
    message: string,
    /** Dónde llevar al paciente para resolverlo. */
    readonly next: "invitation" | "password" | "login" | "retry",
  ) {
    super(message);
    this.name = "ActivationError";
  }
}

export const OFFLINE_MESSAGE = "No hemos podido conectar. Revisa tu conexión e inténtalo de nuevo.";
export const SERVER_MESSAGE = "Algo no ha ido bien por nuestra parte. Inténtalo de nuevo en unos minutos.";

async function readTitle(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { title?: unknown };
    return typeof body.title === "string" ? body.title : "";
  } catch {
    return "";
  }
}

/** POST /invitations/accept (ruta pública). Lanza ActivationError con el mensaje listo para mostrar. */
export async function acceptInvitation(token: string, password: string): Promise<{ email: string }> {
  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}/invitations/accept`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
  } catch {
    throw new ActivationError("offline", OFFLINE_MESSAGE, "retry");
  }
  if (res.ok) {
    const body = (await res.json()) as { email: string };
    return { email: body.email };
  }
  const title = await readTitle(res);
  if (res.status === 400) {
    // La API distingue por el título: contraseña que no cumple, o enlace/código que no vale.
    if (/contrase/i.test(title)) {
      return Promise.reject(new ActivationError("invalid-password", "Tu contraseña no cumple los requisitos. Revisa la lista e inténtalo de nuevo.", "password"));
    }
    return Promise.reject(new ActivationError("invalid-link", "Este código no es válido. Revisa que lo hayas copiado entero o pide a tu fisioterapeuta que te envíe otro.", "invitation"));
  }
  if (res.status === 409) {
    return Promise.reject(new ActivationError("exists", "Ya tienes una cuenta con este email. Inicia sesión.", "login"));
  }
  if (res.status === 410) {
    if (/usad/i.test(title)) {
      return Promise.reject(new ActivationError("used", "Esta invitación ya se ha usado. Inicia sesión con tu email.", "login"));
    }
    return Promise.reject(new ActivationError("expired", "Esta invitación ha caducado. Pide a tu fisioterapeuta que te envíe otra.", "invitation"));
  }
  return Promise.reject(new ActivationError("server", SERVER_MESSAGE, "retry"));
}

export interface MeResponse {
  userId: string;
  role: "profesional" | "admin_clinica" | "paciente";
  profileId: string;
  tenant: { tenantId: string; name?: string };
}

export class UnauthorizedError extends Error {}

/** GET /me con el JWT (id token) de Cognito. */
export async function getMe(idToken: string): Promise<MeResponse> {
  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}/me`, { headers: { authorization: `Bearer ${idToken}` } });
  } catch {
    throw new Error(OFFLINE_MESSAGE);
  }
  if (res.status === 401 || res.status === 403) throw new UnauthorizedError("Sesión no válida");
  if (!res.ok) throw new Error(SERVER_MESSAGE);
  return (await res.json()) as MeResponse;
}
