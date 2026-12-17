import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { App } from "../App";
import { AuthProvider } from "./AuthContext";
import { AuthError, type AuthProvider as Provider, type SignInResult } from "./types";

const ME = {
  userId: "u1",
  role: "profesional",
  profileId: "pro_" + "a".repeat(32),
  tenant: { tenantId: "ten_" + "b".repeat(32), name: "Consulta Ficticia" },
  professional: { name: "Lucía Ficticia" },
};

function fakeProvider(over: Partial<Provider> = {}): Provider {
  return {
    restore: vi.fn(async () => false),
    signIn: vi.fn(async (): Promise<SignInResult> => ({ status: "signed-in" })),
    completeNewPassword: vi.fn(async (): Promise<SignInResult> => ({ status: "signed-in" })),
    submitMfaCode: vi.fn(async (): Promise<SignInResult> => ({ status: "signed-in" })),
    signOut: vi.fn(),
    getIdToken: vi.fn(async () => "tok"),
    ...over,
  };
}

function mockFetch(status = 200) {
  const fn = vi.fn(async (url: string) => ({ ok: status < 400, status, json: async () => (String(url).includes("/patients") ? { items: [] } : ME) }) as Response);
  vi.stubGlobal("fetch", fn);
  return fn;
}

function renderApp(provider: Provider) {
  return render(
    <MemoryRouter>
      <AuthProvider provider={provider} apiUrl="https://api.test">
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

async function fillLogin() {
  await userEvent.type(await screen.findByLabelText("Correo electrónico"), "lucia@example.test");
  await userEvent.type(screen.getByLabelText("Contraseña"), "una-clave");
  await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
}

afterEach(() => vi.unstubAllGlobals());

describe("inicio de sesión", () => {
  it("muestra el login si no hay sesión", async () => {
    mockFetch();
    renderApp(fakeProvider());
    expect(await screen.findByRole("heading", { name: "Inicia sesión" })).toBeInTheDocument();
  });

  it("entra, llama a /me y muestra profesional y consulta", async () => {
    const fetchMock = mockFetch();
    const provider = fakeProvider();
    renderApp(provider);
    await fillLogin();
    expect(await screen.findByText("Lucía Ficticia")).toBeInTheDocument();
    expect(screen.getByText("Consulta Ficticia")).toBeInTheDocument();
    expect(provider.signIn).toHaveBeenCalledWith("lucia@example.test", "una-clave");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.test/me");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect(screen.getByRole("navigation", { name: "Principal" })).toHaveTextContent("Pacientes");
  });

  it("credenciales erróneas: mensaje amable en castellano", async () => {
    mockFetch();
    renderApp(fakeProvider({ signIn: vi.fn(async () => { throw new AuthError("invalid-credentials"); }) }));
    await fillLogin();
    expect(await screen.findByRole("alert")).toHaveTextContent("El correo o la contraseña no coinciden");
  });

  it("contraseña temporal: pide una nueva y valida la política", async () => {
    mockFetch();
    const provider = fakeProvider({ signIn: vi.fn(async (): Promise<SignInResult> => ({ status: "new-password-required" })) });
    renderApp(provider);
    await fillLogin();
    expect(await screen.findByRole("heading", { name: "Elige tu contraseña" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Contraseña nueva"), "corta");
    await userEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }));
    expect(screen.getByRole("alert")).toHaveTextContent("al menos 12 caracteres");
    expect(provider.completeNewPassword).not.toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText("Contraseña nueva"));
    await userEvent.type(screen.getByLabelText("Contraseña nueva"), "UnaClaveLarga123");
    await userEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }));
    expect(await screen.findByText("Lucía Ficticia")).toBeInTheDocument();
    expect(provider.completeNewPassword).toHaveBeenCalledWith("UnaClaveLarga123");
  });

  it("doble factor: pide el código y lo envía", async () => {
    mockFetch();
    const provider = fakeProvider({ signIn: vi.fn(async (): Promise<SignInResult> => ({ status: "mfa-required", method: "totp" })) });
    renderApp(provider);
    await fillLogin();
    await userEvent.type(await screen.findByLabelText("Código de 6 dígitos"), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Verificar" }));
    expect(await screen.findByText("Lucía Ficticia")).toBeInTheDocument();
    expect(provider.submitMfaCode).toHaveBeenCalledWith("123456");
  });

  it("cerrar sesión vuelve al login", async () => {
    mockFetch();
    const provider = fakeProvider();
    renderApp(provider);
    await fillLogin();
    await userEvent.click(await screen.findByRole("button", { name: "Cerrar sesión" }));
    expect(await screen.findByRole("heading", { name: "Inicia sesión" })).toBeInTheDocument();
    expect(provider.signOut).toHaveBeenCalled();
  });

  it("sesión caducada (401 en /me): vuelve al login con aviso", async () => {
    mockFetch(401);
    renderApp(fakeProvider());
    await fillLogin();
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Tu sesión ha caducado"));
    expect(screen.getByRole("heading", { name: "Inicia sesión" })).toBeInTheDocument();
  });

  it("restaura una sesión guardada sin pedir credenciales", async () => {
    mockFetch();
    renderApp(fakeProvider({ restore: vi.fn(async () => true) }));
    expect(await screen.findByText("Lucía Ficticia")).toBeInTheDocument();
  });
});
