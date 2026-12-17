/** Resultado de un paso del inicio de sesión. */
export type SignInResult =
  | { status: "signed-in" }
  /** Primer acceso con contraseña temporal: hay que elegir una nueva. */
  | { status: "new-password-required" }
  /** Doble factor activado: hay que introducir el código (app autenticadora o SMS). */
  | { status: "mfa-required"; method: "totp" | "sms" };

export type AuthErrorCode =
  | "invalid-credentials"
  | "password-policy"
  | "code-mismatch"
  | "too-many-attempts"
  | "session-expired"
  | "network"
  | "unknown";

export class AuthError extends Error {
  constructor(
    public readonly code: AuthErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "AuthError";
  }
}

/** Contrato que usa la interfaz; la implementación real es Cognito (SRP) y en tests se sustituye. */
export interface AuthProvider {
  /** Recupera una sesión guardada, si la hay y sigue siendo válida. */
  restore(): Promise<boolean>;
  signIn(email: string, password: string): Promise<SignInResult>;
  completeNewPassword(newPassword: string): Promise<SignInResult>;
  submitMfaCode(code: string): Promise<SignInResult>;
  signOut(): void;
  /** Token de identidad vigente (renovado si hace falta). null si no hay sesión. */
  getIdToken(): Promise<string | null>;
}
