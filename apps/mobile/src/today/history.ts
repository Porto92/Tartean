import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "tartean.activeDays";
/** Con 60 días de memoria sobra para la racha y la semana. */
const MAX_DAYS = 60;

/** Días (YYYY-MM-DD) en que este móvil registró algún ejercicio hecho. La API no da historial al paciente. */
export async function loadActiveDays(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((d): d is string => typeof d === "string") : []);
  } catch {
    return new Set();
  }
}

export async function markActiveDay(date: string): Promise<Set<string>> {
  const days = await loadActiveDays();
  days.add(date);
  const kept = [...days].sort().slice(-MAX_DAYS);
  await AsyncStorage.setItem(KEY, JSON.stringify(kept));
  return new Set(kept);
}
