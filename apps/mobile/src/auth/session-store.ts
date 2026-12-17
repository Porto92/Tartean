import * as SecureStore from "expo-secure-store";
import type { Session } from "./types";

// Un valor por clave: SecureStore recomienda valores pequeños.
const KEYS = { email: "tartean.email", idToken: "tartean.idToken", refreshToken: "tartean.refreshToken", expiresAt: "tartean.expiresAt" } as const;

export async function saveSession(s: Session): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(KEYS.email, s.email),
    SecureStore.setItemAsync(KEYS.idToken, s.idToken),
    SecureStore.setItemAsync(KEYS.refreshToken, s.refreshToken),
    SecureStore.setItemAsync(KEYS.expiresAt, String(s.expiresAt)),
  ]);
}

export async function loadSession(): Promise<Session | null> {
  const [email, idToken, refreshToken, expiresAt] = await Promise.all(Object.values(KEYS).map((k) => SecureStore.getItemAsync(k)));
  if (!email || !idToken || !refreshToken || !expiresAt) return null;
  return { email, idToken, refreshToken, expiresAt: Number(expiresAt) };
}

export async function clearSession(): Promise<void> {
  await Promise.all(Object.values(KEYS).map((k) => SecureStore.deleteItemAsync(k)));
}
