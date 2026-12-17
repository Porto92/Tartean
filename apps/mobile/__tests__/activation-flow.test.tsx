import { useEffect } from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { useActivation } from "../src/activation/ActivationProvider";
import Consents from "../app/consentimientos";
import Invitation from "../app/invitacion";
import CreatePassword from "../app/contrasena";
import { renderThemed } from "../test-support/render";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: string }) => {
    const { createElement } = require("react");
    const { Text } = require("react-native");
    return createElement(Text, null, `redirige:${href}`);
  },
}));

const TOKEN = "abcDEF123456_-xyz789";
const reply = (status: number, body: unknown) => jest.fn().mockResolvedValue({ ok: status < 300, status, json: async () => body });

/** Deja el flujo en el paso de consentimientos con token y contraseña ya introducidos. */
function Seed({ children }: { children: React.ReactNode }) {
  const a = useActivation();
  useEffect(() => {
    a.setToken(TOKEN);
    a.setPassword("Contrasena-Segura-1");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return a.token ? <>{children}</> : null;
}

beforeEach(() => {
  Object.values(mockRouter).forEach((f) => f.mockClear());
  mockParams = {};
});

describe("invitación", () => {
  it("rellena el código desde el deep link tartean://invitacion?token=…", async () => {
    mockParams = { token: TOKEN };
    await renderThemed(<Invitation />);
    await waitFor(() => expect(screen.getByLabelText("Código de invitación").props.value).toBe(TOKEN));
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/contrasena");
  });

  it("con un código inválido muestra el error y no avanza", async () => {
    await renderThemed(<Invitation />);
    await fireEvent.changeText(screen.getByLabelText("Código de invitación"), "abc");
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText(/No reconocemos este código/)).toBeTruthy();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it("acepta un enlace pegado entero", async () => {
    await renderThemed(<Invitation />);
    await fireEvent.changeText(screen.getByLabelText("Código de invitación"), `tartean://invitacion?token=${TOKEN}`);
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/contrasena");
  });
});

describe("contraseña", () => {
  it("sin código vuelve a la invitación", async () => {
    await renderThemed(<CreatePassword />);
    expect(screen.getByText("redirige:/invitacion")).toBeTruthy();
  });

  it("valida en vivo y solo deja continuar con una contraseña válida que coincide", async () => {
    await renderThemed(
      <Seed>
        <CreatePassword />
      </Seed>,
    );
    const btn = () => screen.getByRole("button", { name: "Continuar" });
    // Con el flujo sembrado ya hay contraseña válida; la vaciamos para probar el estado inicial.
    await fireEvent.changeText(screen.getByLabelText("Contraseña"), "corta");
    await fireEvent.changeText(screen.getByLabelText("Repite la contraseña"), "corta");
    expect(btn().props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText(/Falta: 12 caracteres o más/)).toBeTruthy();
    expect(screen.getByText(/Falta: Una letra mayúscula/)).toBeTruthy();
    expect(screen.getByText(/Listo: Una letra minúscula/)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("Contraseña"), "Contrasena-Segura-1");
    expect(screen.getByText(/Listo: 12 caracteres o más/)).toBeTruthy();
    expect(screen.getByText("Las contraseñas no coinciden")).toBeTruthy();
    expect(btn().props.accessibilityState).toMatchObject({ disabled: true });

    await fireEvent.changeText(screen.getByLabelText("Repite la contraseña"), "Contrasena-Segura-1");
    expect(btn().props.accessibilityState).toMatchObject({ disabled: false });
    await fireEvent.press(btn());
    expect(mockRouter.push).toHaveBeenCalledWith("/consentimientos");
  });
});

describe("consentimientos y activación", () => {
  const mount = () =>
    renderThemed(
      <Seed>
        <Consents />
      </Seed>,
    );
  const acceptAll = async () => {
    for (const c of screen.getAllByRole("checkbox")) await fireEvent.press(c);
  };

  it("marca el texto como BORRADOR y exige aceptar todo", async () => {
    await mount();
    expect(screen.getByText("BORRADOR")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Crear mi cuenta" }).props.accessibilityState).toMatchObject({ disabled: true });
    await acceptAll();
    expect(screen.getByRole("button", { name: "Crear mi cuenta" }).props.accessibilityState).toMatchObject({ disabled: false });
  });

  it("éxito: llama a la API y pasa a la pantalla de cuenta lista", async () => {
    const f = reply(201, { email: "paciente.ficticio@example.com" });
    globalThis.fetch = f as never;
    await mount();
    await acceptAll();
    await fireEvent.press(screen.getByRole("button", { name: "Crear mi cuenta" }));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/listo"));
    expect(JSON.parse(f.mock.calls[0]![1].body)).toEqual({ token: TOKEN, password: "Contrasena-Segura-1" });
  });

  it.each([
    [400, { title: "El enlace de invitación no es válido" }, /código no es válido/, "Volver al código"],
    [400, { title: "La contraseña no cumple los requisitos" }, /contraseña no cumple/, "Cambiar la contraseña"],
    [409, { title: "Ya existe una cuenta con este email. Inicia sesión." }, /Ya tienes una cuenta/, "Iniciar sesión"],
    [410, { title: "La invitación ha caducado. Pide a tu fisioterapeuta que te envíe otra." }, /ha caducado/, "Volver al código"],
  ])("error %i: mensaje en castellano y salida clara", async (status, body, msg, action) => {
    globalThis.fetch = reply(status, body) as never;
    await mount();
    await acceptAll();
    await fireEvent.press(screen.getByRole("button", { name: "Crear mi cuenta" }));
    expect(await screen.findByText(msg)).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: action })).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("sin red: avisa y deja reintentar", async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new TypeError("Network request failed")) as never;
    await mount();
    await acceptAll();
    await fireEvent.press(screen.getByRole("button", { name: "Crear mi cuenta" }));
    expect(await screen.findByText(/No hemos podido conectar/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Crear mi cuenta" }).props.accessibilityState).toMatchObject({ disabled: false });
  });
});
