import { Material, type Exercise } from "@tartean/domain";

export const MATERIALS = Material.options;

export const MATERIAL_LABELS: Record<Material, string> = {
  esterilla: "Esterilla",
  banda_elastica: "Banda elástica",
  fitball: "Fitball",
  silla: "Silla",
  mancuernas: "Mancuernas",
  toalla: "Toalla",
  pared: "Pared",
  ninguno: "Sin material",
};

export const DIFFICULTIES: Exercise["difficulty"][] = ["baja", "media", "alta"];
export const DIFFICULTY_LABELS: Record<Exercise["difficulty"], string> = { baja: "Baja", media: "Media", alta: "Alta" };

/** Zonas sugeridas. La zona es texto libre en el dominio; la API la compara sin tildes ni mayúsculas. */
export const ZONES = ["Cuello", "Hombro", "Espalda", "Codo", "Muñeca y mano", "Cadera", "Rodilla", "Tobillo y pie", "Core"];

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m} min` : `${m} min ${s} s`;
}
