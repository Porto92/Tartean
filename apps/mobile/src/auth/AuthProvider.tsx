import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { refreshSession, signInWithSrp } from "./cognito";
import { clearSession, loadSession, saveSession } from "./session-store";
import type { Session } from "./types";

/** Margen para renovar antes de que el token caduque. */
const SKEW_MS = 60_000;

interface AuthState {
  /** true mientras se comprueba si hay una sesión guardada. */
  loading: boolean;
  session: Session | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** id token vigente (renueva si hace falta) o null si la sesión ya no es válida. */
  getToken: () => Promise<string | null>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    let alive = true;
    loadSession()
      .then((s) => alive && setSession(s))
      .catch(() => undefined)
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const s = await signInWithSrp(email.trim().toLowerCase(), password);
    await saveSession(s);
    setSession(s);
  }, []);

  const signOut = useCallback(async () => {
    await clearSession();
    setSession(null);
  }, []);

  const getToken = useCallback(async () => {
    if (!session) return null;
    if (session.expiresAt - SKEW_MS > Date.now()) return session.idToken;
    try {
      const s = await refreshSession(session.email, session.refreshToken);
      await saveSession(s);
      setSession(s);
      return s.idToken;
    } catch {
      await signOut();
      return null;
    }
  }, [session, signOut]);

  const value = useMemo(() => ({ loading, session, signIn, signOut, getToken }), [loading, session, signIn, signOut, getToken]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return v;
}
