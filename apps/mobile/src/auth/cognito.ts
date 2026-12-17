import "react-native-get-random-values";
import {
  AuthenticationDetails,
  CognitoRefreshToken,
  CognitoUser,
  CognitoUserPool,
  type CognitoUserSession,
} from "amazon-cognito-identity-js";
import { config } from "../config";
import type { Session } from "./types";

/** Almacén en memoria: la librería guardaría tokens por su cuenta; los guardamos nosotros en SecureStore. */
class MemoryStorage {
  private data: Record<string, string> = {};
  setItem(key: string, value: string) { this.data[key] = value; return value; }
  getItem(key: string) { return this.data[key] ?? null; }
  removeItem(key: string) { delete this.data[key]; return true; }
  clear() { this.data = {}; return {}; }
}

let pool: CognitoUserPool | null = null;
function getPool(): CognitoUserPool {
  pool ??= new CognitoUserPool({
    UserPoolId: config.userPoolId,
    ClientId: config.userPoolClientId,
    Storage: new MemoryStorage(),
  });
  return pool;
}

export type SignInFailure = "bad-credentials" | "offline" | "unknown";
export class SignInError extends Error {
  constructor(readonly kind: SignInFailure, message: string) {
    super(message);
    this.name = "SignInError";
  }
}

const toSession = (email: string, s: CognitoUserSession): Session => ({
  email,
  idToken: s.getIdToken().getJwtToken(),
  refreshToken: s.getRefreshToken().getToken(),
  expiresAt: s.getIdToken().getExpiration() * 1000,
});

function classify(err: unknown): SignInError {
  const code = (err as { code?: string; name?: string })?.code ?? (err as { name?: string })?.name ?? "";
  if (code === "NotAuthorizedException" || code === "UserNotFoundException") {
    return new SignInError("bad-credentials", "El email o la contraseña no son correctos. Revísalos e inténtalo de nuevo.");
  }
  if (code === "NetworkError" || /network/i.test(String((err as Error)?.message))) {
    return new SignInError("offline", "No hemos podido conectar. Revisa tu conexión e inténtalo de nuevo.");
  }
  if (code === "TooManyRequestsException" || code === "LimitExceededException") {
    return new SignInError("unknown", "Hemos recibido demasiados intentos. Espera unos minutos e inténtalo de nuevo.");
  }
  return new SignInError("unknown", "No hemos podido iniciar sesión. Inténtalo de nuevo en unos minutos.");
}

/** Inicio de sesión con SRP: la contraseña nunca viaja en claro. */
export function signInWithSrp(email: string, password: string): Promise<Session> {
  const user = new CognitoUser({ Username: email, Pool: getPool(), Storage: new MemoryStorage() });
  return new Promise((resolve, reject) => {
    user.authenticateUser(new AuthenticationDetails({ Username: email, Password: password }), {
      onSuccess: (s) => resolve(toSession(email, s)),
      onFailure: (e) => reject(classify(e)),
      newPasswordRequired: () => reject(new SignInError("unknown", "Tu cuenta necesita un paso más. Pide ayuda a tu fisioterapeuta.")),
    });
  });
}

/** Renueva la sesión con el refresh token. */
export function refreshSession(email: string, refreshToken: string): Promise<Session> {
  const user = new CognitoUser({ Username: email, Pool: getPool(), Storage: new MemoryStorage() });
  return new Promise((resolve, reject) => {
    user.refreshSession(new CognitoRefreshToken({ RefreshToken: refreshToken }), (err, s: CognitoUserSession | null) => {
      if (err || !s) return reject(err ? classify(err) : new SignInError("unknown", "Sesión caducada"));
      // Cognito no devuelve un refresh token nuevo al renovar: conservamos el actual.
      resolve({ ...toSession(email, s), refreshToken });
    });
  });
}
