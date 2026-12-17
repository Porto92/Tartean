import { ActivationError, acceptInvitation, getMe, UnauthorizedError } from "../src/api/client";

const TOKEN = "abcDEF123456_-xyz789";
const reply = (status: number, body: unknown) => jest.fn().mockResolvedValue({ ok: status >= 200 && status < 300, status, json: async () => body });
const failure = async (p: Promise<unknown>) => (await p.then(() => null, (e) => e)) as ActivationError;

describe("acceptInvitation", () => {
  afterEach(() => jest.restoreAllMocks());

  it("201: devuelve el email y envía token y contraseña por POST", async () => {
    const f = reply(201, { email: "paciente.ficticio@example.com" });
    globalThis.fetch = f as never;
    await expect(acceptInvitation(TOKEN, "Contrasena-Segura-1")).resolves.toEqual({ email: "paciente.ficticio@example.com" });
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toMatch(/\/invitations\/accept$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ token: TOKEN, password: "Contrasena-Segura-1" });
  });

  it("400 por enlace inválido: lleva de vuelta al código", async () => {
    globalThis.fetch = reply(400, { title: "El enlace de invitación no es válido" }) as never;
    const e = await failure(acceptInvitation(TOKEN, "x"));
    expect(e).toBeInstanceOf(ActivationError);
    expect(e.kind).toBe("invalid-link");
    expect(e.next).toBe("invitation");
    expect(e.message).toMatch(/código no es válido/);
  });

  it("400 por contraseña: lleva a cambiar la contraseña", async () => {
    globalThis.fetch = reply(400, { title: "La contraseña no cumple los requisitos" }) as never;
    const e = await failure(acceptInvitation(TOKEN, "x"));
    expect(e.kind).toBe("invalid-password");
    expect(e.next).toBe("password");
  });

  it("409: ya existe la cuenta, lleva a iniciar sesión", async () => {
    globalThis.fetch = reply(409, { title: "Ya existe una cuenta con este email. Inicia sesión." }) as never;
    const e = await failure(acceptInvitation(TOKEN, "x"));
    expect(e.kind).toBe("exists");
    expect(e.next).toBe("login");
    expect(e.message).toMatch(/Inicia sesión/);
  });

  it("410 caducada: pide otra invitación", async () => {
    globalThis.fetch = reply(410, { title: "La invitación ha caducado. Pide a tu fisioterapeuta que te envíe otra." }) as never;
    const e = await failure(acceptInvitation(TOKEN, "x"));
    expect(e.kind).toBe("expired");
    expect(e.message).toMatch(/ha caducado/);
  });

  it("410 usada: lleva a iniciar sesión", async () => {
    globalThis.fetch = reply(410, { title: "Esta invitación ya se ha usado. Inicia sesión con tu email." }) as never;
    const e = await failure(acceptInvitation(TOKEN, "x"));
    expect(e.kind).toBe("used");
    expect(e.next).toBe("login");
  });

  it("sin red: mensaje de conexión y reintento", async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new TypeError("Network request failed")) as never;
    const e = await failure(acceptInvitation(TOKEN, "x"));
    expect(e.kind).toBe("offline");
    expect(e.next).toBe("retry");
    expect(e.message).toMatch(/conexión/);
  });

  it("500: mensaje amable sin culpar al paciente", async () => {
    globalThis.fetch = reply(500, {}) as never;
    const e = await failure(acceptInvitation(TOKEN, "x"));
    expect(e.kind).toBe("server");
    expect(e.message).not.toMatch(/tú|culpa/i);
  });

  it("las respuestas no JSON no rompen el mapeo", async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: false, status: 410, json: async () => { throw new Error("no json"); } }) as never;
    expect((await failure(acceptInvitation(TOKEN, "x"))).kind).toBe("expired");
  });
});

describe("getMe", () => {
  it("envía el JWT como Bearer", async () => {
    const f = reply(200, { userId: "u", role: "paciente", profileId: "p", tenant: { tenantId: "t" } });
    globalThis.fetch = f as never;
    await getMe("jwt-ficticio");
    expect(f.mock.calls[0]![1].headers.authorization).toBe("Bearer jwt-ficticio");
  });
  it("401 lanza UnauthorizedError", async () => {
    globalThis.fetch = reply(401, {}) as never;
    await expect(getMe("x")).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
