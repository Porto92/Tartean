import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Text, Pressable } from "react-native";
import { render } from "@testing-library/react-native";
import { AuthProvider, useAuth } from "../src/auth/AuthProvider";
import { clearSession, loadSession, saveSession } from "../src/auth/session-store";
import * as cognito from "../src/auth/cognito";

jest.mock("../src/auth/cognito", () => {
  return { signInWithSrp: jest.fn(), refreshSession: jest.fn() };
});

const session = (over = {}) => ({ email: "paciente.ficticio@example.com", idToken: "id-1", refreshToken: "ref-1", expiresAt: Date.now() + 3_600_000, ...over });

function Probe() {
  const a = useAuth();
  return (
    <>
      <Text testID="estado">{a.loading ? "cargando" : a.session ? `dentro:${a.session.email}` : "fuera"}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="entrar" onPress={() => a.signIn(" Paciente.Ficticio@example.com ", "x").catch(() => undefined)} />
      <Pressable accessibilityRole="button" accessibilityLabel="salir" onPress={() => void a.signOut()} />
      <Pressable accessibilityRole="button" accessibilityLabel="token" onPress={async () => void (globalThis.__token = await a.getToken())} />
    </>
  );
}
declare global { var __token: string | null | undefined }

const mount = () => render(<AuthProvider><Probe /></AuthProvider>);

beforeEach(async () => {
  await clearSession();
  jest.clearAllMocks();
  globalThis.__token = undefined;
});

describe("sesión", () => {
  it("sin sesión guardada queda fuera", async () => {
    await mount();
    await waitFor(() => expect(screen.getByTestId("estado").props.children).toBe("fuera"));
  });

  it("restaura la sesión guardada en SecureStore", async () => {
    await saveSession(session());
    await mount();
    await waitFor(() => expect(screen.getByTestId("estado").props.children).toBe("dentro:paciente.ficticio@example.com"));
  });

  it("iniciar sesión normaliza el email y guarda los tokens", async () => {
    (cognito.signInWithSrp as jest.Mock).mockResolvedValue(session());
    await mount();
    await waitFor(() => expect(screen.getByTestId("estado").props.children).toBe("fuera"));
    await fireEvent.press(screen.getByRole("button", { name: "entrar" }));
    await waitFor(() => expect(screen.getByTestId("estado").props.children).toBe("dentro:paciente.ficticio@example.com"));
    expect(cognito.signInWithSrp).toHaveBeenCalledWith("paciente.ficticio@example.com", "x");
    expect((await loadSession())?.idToken).toBe("id-1");
  });

  it("cerrar sesión borra lo guardado", async () => {
    await saveSession(session());
    await mount();
    await waitFor(() => expect(screen.getByTestId("estado").props.children).toContain("dentro"));
    await fireEvent.press(screen.getByRole("button", { name: "salir" }));
    await waitFor(() => expect(screen.getByTestId("estado").props.children).toBe("fuera"));
    expect(await loadSession()).toBeNull();
  });

  it("con el token caducado lo renueva con el refresh token", async () => {
    await saveSession(session({ expiresAt: Date.now() - 1000 }));
    (cognito.refreshSession as jest.Mock).mockResolvedValue(session({ idToken: "id-2" }));
    await mount();
    await waitFor(() => expect(screen.getByTestId("estado").props.children).toContain("dentro"));
    await fireEvent.press(screen.getByRole("button", { name: "token" }));
    await waitFor(() => expect(globalThis.__token).toBe("id-2"));
    expect(cognito.refreshSession).toHaveBeenCalledWith("paciente.ficticio@example.com", "ref-1");
  });

  it("si no se puede renovar, cierra la sesión", async () => {
    await saveSession(session({ expiresAt: Date.now() - 1000 }));
    (cognito.refreshSession as jest.Mock).mockRejectedValue(new Error("caducada"));
    await mount();
    await waitFor(() => expect(screen.getByTestId("estado").props.children).toContain("dentro"));
    await fireEvent.press(screen.getByRole("button", { name: "token" }));
    await waitFor(() => expect(screen.getByTestId("estado").props.children).toBe("fuera"));
    expect(globalThis.__token).toBeNull();
  });
});
