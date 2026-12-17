import { Password } from "@tartean/domain";

export interface PasswordRule {
  id: "length" | "lower" | "upper" | "digit";
  label: string;
  test: (value: string) => boolean;
}

/**
 * Reglas para la lista en vivo. La fuente de verdad es el esquema `Password` del dominio
 * (el mismo que valida la API); estas reglas solo lo desglosan para mostrar qué falta.
 * `password.test.ts` comprueba que ambos coinciden.
 */
export const PASSWORD_RULES: PasswordRule[] = [
  { id: "length", label: "12 caracteres o más", test: (v) => v.length >= 12 },
  { id: "lower", label: "Una letra minúscula", test: (v) => /[a-z]/.test(v) },
  { id: "upper", label: "Una letra mayúscula", test: (v) => /[A-Z]/.test(v) },
  { id: "digit", label: "Un número", test: (v) => /[0-9]/.test(v) },
];

export const isPasswordValid = (value: string): boolean => Password.safeParse(value).success;
