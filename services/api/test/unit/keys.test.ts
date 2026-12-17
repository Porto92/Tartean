import { describe, expect, it } from "vitest";
import { exerciseKey, exerciseZoneIndex, feedbackKey, normalizeZone, planKey, tenantPk } from "../../src/data/keys.js";

describe("claves de DynamoDB", () => {
  it("todas las claves de partición empiezan por el tenant", () => {
    const t = "ten_a";
    expect(exerciseKey(t, "exe_1").PK.startsWith(tenantPk(t))).toBe(true);
    expect(planKey(t, "pat_1", "pla_1", 1).PK.startsWith(tenantPk(t))).toBe(true);
    expect(feedbackKey(t, "pat_1", "2026-12-17T10:00:00Z", "fbk_1").PK.startsWith(tenantPk(t))).toBe(true);
    expect(exerciseZoneIndex(t, "Hombro", "exe_1").GSI1PK.startsWith(tenantPk(t))).toBe(true);
  });

  it("rechaza valores que podrían saltar a la partición de otro tenant", () => {
    expect(() => tenantPk("ten_a#PATIENT#x")).toThrow();
    expect(() => tenantPk("")).toThrow();
  });

  it("ordena las versiones de pauta lexicográficamente", () => {
    const v2 = planKey("ten_a", "pat_1", "pla_1", 2).SK;
    const v10 = planKey("ten_a", "pat_1", "pla_1", 10).SK;
    expect(v2 < v10).toBe(true);
  });

  it("normaliza zonas corporales con tildes y espacios", () => {
    expect(normalizeZone(" Músculo Glúteo ")).toBe("musculo-gluteo");
  });
});
