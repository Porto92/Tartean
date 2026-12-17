import { Password } from "@tartean/domain";
import { PASSWORD_RULES, isPasswordValid } from "../src/activation/password";

const samples = ["", "corta1A", "sinmayusculas123", "SINMINUSCULAS123", "SinNumeros-Largo", "Valida1234567", "Exactamente12A1", "ñandú-Fuerte-2024-ok", "a".repeat(300) + "A1"];

describe("contraseña", () => {
  it("las reglas en vivo coinciden con el esquema Password del dominio", () => {
    for (const s of samples) {
      const rulesOk = PASSWORD_RULES.every((r) => r.test(s));
      // El dominio además limita a 256: ese tope no se muestra como regla.
      expect(rulesOk && s.length <= 256).toBe(Password.safeParse(s).success);
      expect(isPasswordValid(s)).toBe(Password.safeParse(s).success);
    }
  });

  it("cada regla falla justo cuando el dominio da su mensaje", () => {
    const issues = (s: string) => Password.safeParse(s).error?.issues.map((i) => i.message) ?? [];
    expect(issues("abcdefghijkl").length).toBe(2); // sin mayúscula ni número
    expect(PASSWORD_RULES.filter((r) => !r.test("abcdefghijkl")).map((r) => r.id)).toEqual(["upper", "digit"]);
  });
});
