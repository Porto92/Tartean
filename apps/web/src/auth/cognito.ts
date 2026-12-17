import {
  AuthenticationDetails,
  CognitoUser,
  CognitoUserPool,
  type CognitoUserSession,
} from "amazon-cognito-identity-js";
import type { WebConfig } from "../config";
import { AuthError, type AuthProvider, type SignInResult } from "./types";

function toAuthError(err: unknown): AuthError {
  const e = err as { code?: string; name?: string } | undefined;
  const code = e?.code ?? e?.name;
  switch (code) {
    case "NotAuthorizedException":
    case "UserNotFoundException":
      return new AuthError("invalid-credentials");
    case "InvalidPasswordException":
    case "InvalidParameterException":
      return new AuthError("password-policy");
    case "CodeMismatchException":
    case "ExpiredCodeException":
      return new AuthError("code-mismatch");
    case "LimitExceededException":
    case "TooManyRequestsException":
      return new AuthError("too-many-attempts");
    case "NetworkError":
      return new AuthError("network");
    default:
      return new AuthError("unknown");
  }
}

/** Inicio de sesión con Cognito mediante SRP: la contraseña nunca viaja al servidor. */
export class CognitoAuthProvider implements AuthProvider {
  private readonly pool: CognitoUserPool;
  private pending: CognitoUser | null = null;
  private mfaMethod: "totp" | "sms" = "totp";

  constructor(config: Pick<WebConfig, "userPoolId" | "userPoolClientId">) {
    this.pool = new CognitoUserPool({ UserPoolId: config.userPoolId, ClientId: config.userPoolClientId });
  }

  private askCode(method: "totp" | "sms", resolve: (r: SignInResult) => void): void {
    this.mfaMethod = method;
    resolve({ status: "mfa-required", method });
  }

  restore(): Promise<boolean> {
    const user = this.pool.getCurrentUser();
    if (!user) return Promise.resolve(false);
    return new Promise((resolve) => {
      user.getSession((err: Error | null, session: CognitoUserSession | null) => {
        resolve(!err && !!session && session.isValid());
      });
    });
  }

  signIn(email: string, password: string): Promise<SignInResult> {
    const user = new CognitoUser({ Username: email.trim().toLowerCase(), Pool: this.pool });
    this.pending = user;
    return new Promise((resolve, reject) => {
      user.authenticateUser(new AuthenticationDetails({ Username: email.trim().toLowerCase(), Password: password }), {
        onSuccess: () => {
          this.pending = null;
          resolve({ status: "signed-in" });
        },
        onFailure: (err) => reject(toAuthError(err)),
        newPasswordRequired: () => resolve({ status: "new-password-required" }),
        totpRequired: () => this.askCode("totp", resolve),
        mfaRequired: () => this.askCode("sms", resolve),
        // Cognito no debe pedir elegir factor ni configurar uno nuevo en esta versión.
        mfaSetup: () => reject(new AuthError("unknown", "Configuración de doble factor pendiente")),
        selectMFAType: () => reject(new AuthError("unknown", "Elección de factor no soportada")),
      });
    });
  }

  completeNewPassword(newPassword: string): Promise<SignInResult> {
    const user = this.pending;
    if (!user) return Promise.reject(new AuthError("session-expired"));
    return new Promise((resolve, reject) => {
      user.completeNewPasswordChallenge(
        newPassword,
        {},
        {
          onSuccess: () => {
            this.pending = null;
            resolve({ status: "signed-in" });
          },
          onFailure: (err) => reject(toAuthError(err)),
          totpRequired: () => this.askCode("totp", resolve),
          mfaRequired: () => this.askCode("sms", resolve),
        },
      );
    });
  }

  submitMfaCode(code: string): Promise<SignInResult> {
    const user = this.pending;
    if (!user) return Promise.reject(new AuthError("session-expired"));
    return new Promise((resolve, reject) => {
      const callbacks = {
        onSuccess: () => {
          this.pending = null;
          resolve({ status: "signed-in" } as SignInResult);
        },
        onFailure: (err: unknown) => reject(toAuthError(err)),
      };
      user.sendMFACode(code.trim(), callbacks, this.mfaMethod === "sms" ? "SMS_MFA" : "SOFTWARE_TOKEN_MFA");
    });
  }

  signOut(): void {
    this.pending = null;
    this.pool.getCurrentUser()?.signOut();
  }

  getIdToken(): Promise<string | null> {
    const user = this.pool.getCurrentUser();
    if (!user) return Promise.resolve(null);
    return new Promise((resolve) => {
      user.getSession((err: Error | null, session: CognitoUserSession | null) => {
        resolve(!err && session && session.isValid() ? session.getIdToken().getJwtToken() : null);
      });
    });
  }
}
