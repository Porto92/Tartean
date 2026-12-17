import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

interface ActivationState {
  token: string | null;
  password: string;
  email: string | null;
  setToken: (t: string | null) => void;
  setPassword: (p: string) => void;
  setEmail: (e: string | null) => void;
  reset: () => void;
}

const Ctx = createContext<ActivationState | null>(null);

/** Estado del flujo de activación solo en memoria: la contraseña nunca va en la URL ni se guarda. */
export function ActivationProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const value = useMemo<ActivationState>(
    () => ({ token, password, email, setToken, setPassword, setEmail, reset: () => { setToken(null); setPassword(""); } }),
    [token, password, email],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useActivation(): ActivationState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useActivation debe usarse dentro de <ActivationProvider>");
  return v;
}
