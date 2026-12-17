import { beforeAll, describe, expect, it } from "vitest";
import { newId, type Plan } from "@tartean/domain";
import { createDocumentClient } from "../../src/data/client.js";
import { PlansRepository, PlanVersionConflictError } from "../../src/data/plans-repository.js";
import { ensureTable } from "./table.js";

const endpoint = process.env.AWS_ENDPOINT_URL;
const table = process.env.TARTEAN_TABLE ?? "tartean-local";

describe.skipIf(!endpoint)("PlansRepository (emulador)", () => {
  const repo = new PlansRepository(createDocumentClient(), table);
  beforeAll(() => ensureTable(table));

  const plan = (tenantId: string, patientId: string, planId: string, version: number): Plan => ({
    tenantId,
    patientId,
    planId,
    version,
    startsOn: "2027-01-04",
    items: [{ exerciseId: newId("exe"), sets: 3, reps: 10, weekdays: [1, 3, 5] }],
    createdBy: newId("pro"),
    createdAt: new Date().toISOString(),
  });

  it("versiona sin sobrescribir y mueve el puntero de la vigente", async () => {
    const [t, p, pl] = [newId("ten"), newId("pat"), newId("pla")];
    await repo.createPlan(plan(t, p, pl, 1));
    await repo.addVersion(plan(t, p, pl, 2));
    expect(await repo.getCurrentPointer(t, p)).toEqual({ planId: pl, version: 2 });
    expect((await repo.listVersions(t, p, pl)).map((x) => x.version)).toEqual([1, 2]);
  });

  it("dos ediciones sobre la misma versión: la segunda falla", async () => {
    const [t, p, pl] = [newId("ten"), newId("pat"), newId("pla")];
    await repo.createPlan(plan(t, p, pl, 1));
    await repo.addVersion(plan(t, p, pl, 2));
    await expect(repo.addVersion(plan(t, p, pl, 2))).rejects.toBeInstanceOf(PlanVersionConflictError);
  });

  it("otro tenant no ve la pauta ni sus versiones", async () => {
    const [t, p, pl] = [newId("ten"), newId("pat"), newId("pla")];
    await repo.createPlan(plan(t, p, pl, 1));
    const other = newId("ten");
    expect(await repo.getCurrentPointer(other, p)).toBeUndefined();
    expect(await repo.listVersions(other, p, pl)).toEqual([]);
  });

  it("plantillas aisladas por tenant", async () => {
    const t = newId("ten");
    await repo.createTemplate({
      tenantId: t,
      templateId: newId("tpl"),
      name: "Rodilla fase 1",
      items: [{ exerciseId: newId("exe"), sets: 2, reps: 15, weekdays: [2, 4] }],
      createdBy: newId("pro"),
      createdAt: new Date().toISOString(),
    });
    expect(await repo.listTemplates(t)).toHaveLength(1);
    expect(await repo.listTemplates(newId("ten"))).toHaveLength(0);
  });
});
