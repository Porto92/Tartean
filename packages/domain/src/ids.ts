import { randomUUID } from "node:crypto";

/** Identificadores con prefijo: se leen en logs y no se confunden entre entidades. */
export type IdPrefix = "ten" | "pro" | "pat" | "exe" | "pla" | "fbk" | "msg" | "ses" | "inv" | "tpl";

export function newId(prefix: IdPrefix): string {
  return `${prefix}_${randomUUID().replace(/-/g, "")}`;
}

export function hasPrefix(id: string, prefix: IdPrefix): boolean {
  return new RegExp(`^${prefix}_[0-9a-f]{32}$`).test(id);
}
