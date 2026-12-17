
/** Identificadores con prefijo: se leen en logs y no se confunden entre entidades. */
export type IdPrefix = "ten" | "pro" | "pat" | "exe" | "pla" | "fbk" | "msg" | "ses" | "inv" | "tpl";

export function newId(prefix: IdPrefix): string {
  // Web Crypto: disponible en Node 20, navegadores y React Native (con react-native-get-random-values
  // + polyfill de randomUUID). Así el dominio se puede usar en la API, la web y la app.
  return `${prefix}_${globalThis.crypto.randomUUID().replace(/-/g, "")}`;
}

export function hasPrefix(id: string, prefix: IdPrefix): boolean {
  return new RegExp(`^${prefix}_[0-9a-f]{32}$`).test(id);
}
