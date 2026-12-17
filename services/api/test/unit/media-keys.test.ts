import { describe, expect, it } from "vitest";
import { exerciseMediaPrefix, exerciseVideoKey, keyBelongsTo, parseExerciseVideoKey } from "../../src/media/media-keys.js";

const T = "ten_" + "a".repeat(32);
const E = "exe_" + "1".repeat(32);
const U = "123e4567-e89b-42d3-a456-426614174000";

describe("claves de S3 de vídeos", () => {
  it("construye tenants/<tenant>/exercises/<ejercicio>/<uuid>.<ext>", () => {
    expect(exerciseVideoKey(T, E, "video/mp4", U)).toBe(`tenants/${T}/exercises/${E}/${U}.mp4`);
    expect(exerciseVideoKey(T, E, "video/quicktime", U)).toBe(`tenants/${T}/exercises/${E}/${U}.mov`);
    expect(exerciseVideoKey(T, E, "video/mp4")).toMatch(/\.mp4$/);
  });

  it.each(["", "a/b", "../x", "a#b", "a b", "a\\b", "a%2Fb", "a.b"])("rechaza el segmento peligroso %j", (bad) => {
    expect(() => exerciseMediaPrefix(bad, E)).toThrow();
    expect(() => exerciseMediaPrefix(T, bad)).toThrow();
  });

  it("rechaza tipos y uuid no válidos", () => {
    expect(() => exerciseVideoKey(T, E, "video/avi" as never)).toThrow();
    expect(() => exerciseVideoKey(T, E, "video/mp4", "../../x")).toThrow();
  });

  it("parsea solo claves exactas y comprueba pertenencia", () => {
    const k = exerciseVideoKey(T, E, "video/mp4", U);
    expect(parseExerciseVideoKey(k)).toEqual({ tenantId: T, exerciseId: E, contentType: "video/mp4" });
    expect(keyBelongsTo(k, T, E)).toBe(true);
    expect(keyBelongsTo(k, "ten_" + "b".repeat(32), E)).toBe(false);
    expect(keyBelongsTo(k, T, "exe_" + "2".repeat(32))).toBe(false);
    for (const bad of [`${k}/../x`, `tenants/${T}/exercises/${E}/../${U}.mp4`, `x/${k}`, `${k}.exe`, `tenants/${T}/exercises/${E}/${U}.mp4\n`, `tenants/${T}/exercises/${E}/x.mp4`]) {
      expect(parseExerciseVideoKey(bad)).toBeUndefined();
    }
  });
});
