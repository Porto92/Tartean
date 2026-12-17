import { parseInvitationInput } from "../src/activation/invitation-link";

const TOKEN = "abcDEF123456_-xyz789";

describe("parseInvitationInput", () => {
  it("acepta el código a secas", () => expect(parseInvitationInput(TOKEN)).toBe(TOKEN));
  it("ignora espacios alrededor", () => expect(parseInvitationInput(`  ${TOKEN}\n`)).toBe(TOKEN));
  it("extrae el token del deep link", () => expect(parseInvitationInput(`tartean://invitacion?token=${TOKEN}`)).toBe(TOKEN));
  it("extrae el token de un enlace https", () => expect(parseInvitationInput(`https://tartean.example/invitacion?x=1&token=${TOKEN}#a`)).toBe(TOKEN));
  it("decodifica el token", () => expect(parseInvitationInput("tartean://invitacion?token=abc%2Bdef1234567")).toBe("abc+def1234567"));
  it.each([["vacío", ""], ["demasiado corto", "abc"], ["texto con espacios", "hola que tal"], ["enlace sin token", "tartean://invitacion"], ["token corto en enlace", "tartean://invitacion?token=abc"]])("rechaza %s", (_n, v) =>
    expect(parseInvitationInput(v)).toBeNull(),
  );
  it("rechaza null y undefined", () => {
    expect(parseInvitationInput(null)).toBeNull();
    expect(parseInvitationInput(undefined)).toBeNull();
  });
});
