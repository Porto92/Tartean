import { AcceptInvitationBody } from "@tartean/domain";

const TokenSchema = AcceptInvitationBody.shape.token;

/**
 * Extrae el token de lo que el paciente pega o abre: el código a secas, o un enlace
 * (`tartean://invitacion?token=…` o https://…?token=…). Devuelve null si no es válido.
 */
export function parseInvitationInput(input: string | null | undefined): string | null {
  const text = (input ?? "").trim();
  if (!text) return null;
  const fromQuery = /[?&]token=([^&#\s]+)/.exec(text);
  let candidate = text;
  if (fromQuery) {
    try {
      candidate = decodeURIComponent(fromQuery[1]!);
    } catch {
      return null;
    }
  } else if (/[:/?#\s]/.test(text)) {
    return null;
  }
  const parsed = TokenSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}
