import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createApiClient, type ApiClient, type MeResponse } from "../api/client";
import type { AuthProvider as Provider, SignInResult } from "./types";

export type AuthStatus =
  | "loading"
  | "signed-out"
  /** Contraseña temporal: falta elegir una nueva. */
  | "new-password"
  /** Falta el código del doble factor. */
  | "mfa"
  | "signed-in";

export interface AuthState {
  status: AuthStatus;
  me: MeResponse | null;
  mfaMethod: "totp" | "sms" | null;
  /** true si se ha vuelto al login porque la sesión caducó. */
  expired: boolean;
  api: ApiClient;
  signIn(email: string, password: string): Promise<void>;
  completeNewPassword(newPassword: string): Promise<void>;
  submitMfaCode(code: string): Promise<void>;
  signOut(): void;
}

export const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ provider, apiUrl, children }: { provider: Provider; apiUrl: string; children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [me, setMe] = useState<MeResponse | null>(null);
  const [mfaMethod, setMfaMethod] = useState<"totp" | "sms" | null>(null);
  const [expired, setExpired] = useState(false);

  const signOut = useCallback(() => {
    provider.signOut();
    setMe(null);
    setMfaMethod(null);
    setExpired(false);
    setStatus("signed-out");
  }, [provider]);

  const onUnauthorized = useRef<() => void>(() => {});
  onUnauthorized.current = () => {
    provider.signOut();
    setMe(null);
    setExpired(true);
    setStatus("signed-out");
  };

  const api = useMemo(
    () => createApiClient({ baseUrl: apiUrl, getToken: () => provider.getIdToken(), onUnauthorized: () => onUnauthorized.current() }),
    [apiUrl, provider],
  );

  /** Tras iniciar sesión: GET /me. Si falla, no dejamos la sesión a medias. */
  const loadMe = useCallback(async () => {
    try {
      const data = await api.getMe();
      setMe(data);
      setStatus("signed-in");
    } catch (err) {
      // Un 401 ya cerró la sesión desde el cliente; cualquier otro fallo también la cierra
      // para no dejar una sesión sin perfil.
      provider.signOut();
      setStatus("signed-out");
      throw err;
    }
  }, [api, provider]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const ok = await provider.restore();
      if (!alive) return;
      if (!ok) return setStatus("signed-out");
      try {
        const data = await api.getMe();
        if (!alive) return;
        setMe(data);
        setStatus("signed-in");
      } catch {
        if (alive) setStatus("signed-out");
      }
    })();
    return () => {
      alive = false;
    };
  }, [provider, api]);

  const handle = useCallback(
    async (result: SignInResult) => {
      if (result.status === "signed-in") {
        setMfaMethod(null);
        setExpired(false);
        await loadMe();
      } else if (result.status === "new-password-required") {
        setStatus("new-password");
      } else {
        setMfaMethod(result.method);
        setStatus("mfa");
      }
    },
    [loadMe],
  );

  const value: AuthState = {
    status,
    me,
    mfaMethod,
    expired,
    api,
    signIn: async (email, password) => handle(await provider.signIn(email, password)),
    completeNewPassword: async (pw) => handle(await provider.completeNewPassword(pw)),
    submitMfaCode: async (code) => handle(await provider.submitMfaCode(code)),
    signOut,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return v;
}
