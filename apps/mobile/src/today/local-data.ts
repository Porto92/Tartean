import AsyncStorage from "@react-native-async-storage/async-storage";
import type { TodayResponse } from "./types";

const OWNER_KEY = "tartean.localOwner";
const CACHE_KEY = "tartean.todayCache";
const OTHER_KEYS = ["tartean.pendingExecutions", "tartean.activeDays", CACHE_KEY];

/** Borra del móvil todo lo guardado para el modo sin conexión. */
export async function clearLocalData(): Promise<void> {
  await AsyncStorage.multiRemove([...OTHER_KEYS, OWNER_KEY]);
}

/**
 * Los datos locales son de una persona. Si entra otra en el mismo móvil, se borran para que
 * no vea su plan ni se envíen sus registros pendientes con la sesión equivocada.
 */
export async function ensureOwner(email: string): Promise<void> {
  const owner = await AsyncStorage.getItem(OWNER_KEY);
  if (owner === email) return;
  await clearLocalData();
  await AsyncStorage.setItem(OWNER_KEY, email);
}

/** Último plan de hoy recibido, para poder verlo sin conexión (solo vale el del mismo día). */
export async function saveTodayCache(today: TodayResponse): Promise<void> {
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(today));
}

export async function loadTodayCache(date: string): Promise<TodayResponse | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as TodayResponse) : null;
    return parsed && parsed.date === date ? parsed : null;
  } catch {
    return null;
  }
}
