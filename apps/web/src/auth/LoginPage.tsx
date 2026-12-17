import { useState, type FormEvent } from "react";
import logo from "@tartean/design-tokens/assets/tartean-logo-horizontal.svg";
import { passwordProblem } from "./password";
import { Button } from "../ui";
import { useAuth } from "./AuthContext";
import { AuthError, type AuthErrorCode } from "./types";

const MESSAGES: Record<AuthErrorCode, string> = {
  "invalid-credentials": "El correo o la contraseña no coinciden. Revísalos e inténtalo de nuevo.",
  "password-policy": "Esa contraseña no cumple los requisitos. Prueba con otra más larga.",
  "code-mismatch": "Ese código no es correcto o ha caducado. Comprueba el último que has recibido.",
  "too-many-attempts": "Has hecho varios intentos seguidos. Espera unos minutos y vuelve a probar.",
  "session-expired": "Este paso ha caducado. Empieza de nuevo desde el inicio de sesión.",
  network: "No hemos podido conectar. Revisa tu conexión e inténtalo otra vez.",
  unknown: "Algo no ha ido bien por nuestra parte. Inténtalo de nuevo en un momento.",
};

function messageOf(err: unknown): string {
  return MESSAGES[err instanceof AuthError ? err.code : "unknown"];
}

function Shell({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <main className="login">
      <section className="login-card" aria-labelledby="login-title">
        <img className="login-logo" src={logo} alt="Tartean" />
        <h1 id="login-title" className="title-md">
          {title}
        </h1>
        {intro ? <p className="body login-intro">{intro}</p> : null}
        {children}
      </section>
    </main>
  );
}

function Field(props: { id: string; label: string; type: string; value: string; onChange: (v: string) => void; autoComplete: string; hint?: string; inputMode?: "numeric" }) {
  return (
    <div className="field">
      <label className="label" htmlFor={props.id}>
        {props.label}
      </label>
      <input
        id={props.id}
        className="input"
        type={props.type}
        value={props.value}
        autoComplete={props.autoComplete}
        inputMode={props.inputMode}
        onChange={(e) => props.onChange(e.target.value)}
        aria-describedby={props.hint ? `${props.id}-hint` : undefined}
        required
      />
      {props.hint ? (
        <p id={`${props.id}-hint`} className="caption field-hint">
          {props.hint}
        </p>
      ) : null}
    </div>
  );
}

function ErrorNote({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="form-error">
      {text}
    </p>
  ) : null;
}

export function LoginPage() {
  const auth = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent, action: () => Promise<void>) {
    e.preventDefault();
    void run(action);
  }

  if (auth.status === "new-password") {
    return (
      <Shell title="Elige tu contraseña" intro="Es tu primer acceso. Crea una contraseña nueva para continuar.">
        <form onSubmit={(e) => {
          const problem = passwordProblem(newPassword);
          if (problem) {
            e.preventDefault();
            setError(problem);
            return;
          }
          submit(e, () => auth.completeNewPassword(newPassword));
        }}>
          <Field id="new-password" label="Contraseña nueva" type="password" value={newPassword} onChange={setNewPassword} autoComplete="new-password" hint="Al menos 12 caracteres, con mayúscula, minúscula y número." />
          <ErrorNote text={error} />
          <Button type="submit" size="lg" disabled={busy} className="login-submit">
            Guardar contraseña
          </Button>
        </form>
      </Shell>
    );
  }

  if (auth.status === "mfa") {
    return (
      <Shell
        title="Verifica que eres tú"
        intro={auth.mfaMethod === "sms" ? "Te hemos enviado un código por SMS." : "Introduce el código de tu aplicación de autenticación."}
      >
        <form onSubmit={(e) => submit(e, () => auth.submitMfaCode(code))}>
          <Field id="mfa-code" label="Código de 6 dígitos" type="text" inputMode="numeric" value={code} onChange={setCode} autoComplete="one-time-code" />
          <ErrorNote text={error} />
          <Button type="submit" size="lg" disabled={busy} className="login-submit">
            Verificar
          </Button>
        </form>
      </Shell>
    );
  }

  return (
    <Shell title="Inicia sesión" intro="Accede a tu consulta para seguir a tus pacientes entre sesiones.">
      {auth.expired ? (
        <p role="status" className="form-notice">
          Tu sesión ha caducado. Vuelve a iniciar sesión para continuar.
        </p>
      ) : null}
      <form onSubmit={(e) => submit(e, () => auth.signIn(email, password))}>
        <Field id="email" label="Correo electrónico" type="email" value={email} onChange={setEmail} autoComplete="username" />
        <Field id="password" label="Contraseña" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
        <ErrorNote text={error} />
        <Button type="submit" size="lg" disabled={busy} className="login-submit">
          Entrar
        </Button>
      </form>
    </Shell>
  );
}
