import { describe, expect, it } from "vitest";
import { newId, type Plan } from "@tartean/domain";
import { planBasedPatientAccess } from "../../src/media/media-storage.js";

describe("planBasedPatientAccess", () => {
  const [t, p, pl, exe] = [newId("ten"), newId("pat"), newId("pla"), newId("exe")];
  const plan = { tenantId: t, patientId: p, planId: pl, version: 2, items: [{ exerciseId: exe }] } as unknown as Plan;
  const access = planBasedPatientAccess({
    getCurrentPointer: async (tenantId, patientId) => (tenantId === t && patientId === p ? { planId: pl, version: 2 } : undefined),
    getVersion: async (tenantId, patientId, planId, version) => (tenantId === t && patientId === p && planId === pl && version === 2 ? plan : undefined),
  });

  it("permite ver un ejercicio de la pauta vigente", async () => {
    expect(await access.canPatientSeeExercise(t, p, exe)).toBe(true);
  });
  it("deniega ejercicios fuera de la pauta, otros pacientes y otros tenants", async () => {
    expect(await access.canPatientSeeExercise(t, p, newId("exe"))).toBe(false);
    expect(await access.canPatientSeeExercise(t, newId("pat"), exe)).toBe(false);
    expect(await access.canPatientSeeExercise(newId("ten"), p, exe)).toBe(false);
  });
});
