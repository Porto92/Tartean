import { describe, expect, it } from "vitest";
import { CATALOG_TENANT_ID, Exercise, newId, hasPrefix } from "../src/index.js";

describe("ids", () => {
  it("genera ids con prefijo y formato estable", () => {
    const id = newId("pat");
    expect(hasPrefix(id, "pat")).toBe(true);
    expect(hasPrefix(id, "pro")).toBe(false);
  });
});

describe("Exercise", () => {
  const now = new Date().toISOString();
  const base = {
    tenantId: newId("ten"),
    exerciseId: newId("exe"),
    title: "Puente de glúteo",
    bodyZone: "Cadera",
    difficulty: "baja",
    steps: ["Túmbate boca arriba con las rodillas flexionadas.", "Eleva la cadera y aguanta 3 segundos."],
    materials: ["esterilla"],
    createdBy: newId("pro"),
    createdAt: now,
    updatedAt: now,
  };

  it("acepta un ejercicio válido y rellena valores por defecto", () => {
    const parsed = Exercise.parse(base);
    expect(parsed.media).toEqual([]);
    expect(parsed.feedbackFields).toEqual([]);
  });

  it("exige al menos un material, aunque sea 'ninguno'", () => {
    expect(() => Exercise.parse({ ...base, materials: [] })).toThrow();
  });

  it("rechaza un tenantId mal formado", () => {
    expect(() => Exercise.parse({ ...base, tenantId: "tenant-1" })).toThrow();
  });

  it("por defecto no está archivado", () => {
    expect(Exercise.parse(base).archived).toBe(false);
  });

  it("rechaza claves de feedbackFields repetidas", () => {
    const dup = [
      { kind: "boolean", key: "dolor", label: "¿Has notado dolor?" },
      { kind: "text", key: "dolor", label: "Cuéntanos más", maxLength: 200 },
    ];
    const r = Exercise.safeParse({ ...base, feedbackFields: dup });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.path).toEqual(["feedbackFields"]);
  });

  it("acepta claves de feedbackFields distintas", () => {
    const ok = [
      { kind: "boolean", key: "dolor", label: "¿Has notado dolor?" },
      { kind: "text", key: "comentario", label: "Cuéntanos más", maxLength: 200 },
    ];
    expect(Exercise.safeParse({ ...base, feedbackFields: ok }).success).toBe(true);
  });
});

describe("catálogo común", () => {
  it("usa un tenantId válido y reservado", () => {
    expect(CATALOG_TENANT_ID).toBe(`ten_${"0".repeat(32)}`);
    expect(hasPrefix(CATALOG_TENANT_ID, "ten")).toBe(true);
  });
});
