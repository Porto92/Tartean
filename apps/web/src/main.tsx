import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@tartean/design-tokens/tokens.css";
import "./ui/ui.css";
import "./app.css";
import "./pages/exercises/exercises.css";
import { App } from "./App";
import { AuthProvider } from "./auth/AuthContext";
import { CognitoAuthProvider } from "./auth/cognito";
import { readConfig } from "./config";
import { applyTheme, initialTheme } from "./theme/theme";

applyTheme(initialTheme());

const root = createRoot(document.getElementById("root")!);
const config = readConfig();

if (!config) {
  root.render(
    <main className="login">
      <section className="login-card">
        <h1 className="title-md">Falta la configuración</h1>
        <p className="body login-intro">
          Define VITE_USER_POOL_ID, VITE_USER_POOL_CLIENT_ID y VITE_API_URL (consulta .env.example) y vuelve a arrancar.
        </p>
      </section>
    </main>,
  );
} else {
  root.render(
    <StrictMode>
      <BrowserRouter>
        <AuthProvider provider={new CognitoAuthProvider(config)} apiUrl={config.apiUrl}>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </StrictMode>,
  );
}
