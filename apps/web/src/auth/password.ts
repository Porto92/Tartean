/**
 * Misma política que `Password` de @tartean/domain (12+ caracteres, mayúscula, minúscula y número).
 * Se repite aquí porque el índice de @tartean/domain importa node:crypto y no puede ir al navegador.
 * Cognito la vuelve a validar en el servidor; esto solo da un mensaje claro antes de enviar.
 */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 12) return "La contraseña debe tener al menos 12 caracteres.";
  if (!/[a-z]/.test(pw)) return "Incluye al menos una letra minúscula.";
  if (!/[A-Z]/.test(pw)) return "Incluye al menos una letra mayúscula.";
  if (!/[0-9]/.test(pw)) return "Incluye al menos un número.";
  return null;
}
