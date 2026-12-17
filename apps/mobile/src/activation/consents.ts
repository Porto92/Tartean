/**
 * BORRADOR: texto provisional, sin revisión jurídica. No es válido para producción.
 * El texto definitivo (y su versión) lo aporta la asesoría legal; ver issue de consentimientos.
 */
export const CONSENTS_VERSION = "borrador-0";

export const CONSENTS = [
  {
    id: "datos-salud",
    label: "Acepto que Tartean trate mis datos de salud para que mi fisioterapeuta pueda seguir mi recuperación.",
  },
  {
    id: "privacidad",
    label: "He leído la política de privacidad y las condiciones de uso.",
  },
] as const;

export type ConsentId = (typeof CONSENTS)[number]["id"];
