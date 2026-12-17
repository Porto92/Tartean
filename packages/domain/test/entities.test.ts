import { describe, expect, it } from "vitest";
import { Exercise, newId, hasPrefix } from "../src/index.js";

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
});
