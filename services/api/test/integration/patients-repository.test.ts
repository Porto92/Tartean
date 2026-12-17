import { beforeAll, describe, expect, it } from "vitest";
import { newId, type Patient } from "@tartean/domain";
import { createDocumentClient } from "../../src/data/client.js";
import { PatientsRepository } from "../../src/data/patients-repository.js";
import { ensureTable } from "./table.js";

const endpoint = process.env.AWS_ENDPOINT_URL;
const table = process.env.TARTEAN_TABLE ?? "tartean-local";

describe.skipIf(!endpoint)("pacientes (emulador)", () => {
  const repo = new PatientsRepository(createDocumentClient(), table);
  beforeAll(() => ensureTable(table));

  const patient = (tenantId: string, over: Partial<Patient> = {}): Patient => ({
    tenantId,
    patientId: newId("pat"),
    name: "Paciente Ficticio",
    email: "ficticio@example.com",
    fictitious: true,
    status: "invitado",
    createdAt: "2026-12-17T10:00:00.000Z",
    ...over,
  });

  it("crea, lee, actualiza contacto, activa y da el alta sin borrar", async () => {
    const p = patient(newId("ten"));
    await repo.create(p);
    expect(await repo.get(p.tenantId, p.patientId)).toEqual(p);
    expect((await repo.updateContact(p.tenantId, p.patientId, { name: "Nombre Nuevo", birthYear: 1980 }))?.name).toBe("Nombre Nuevo");
    expect(await repo.activate(p.tenantId, p.patientId)).toBe(true);
    expect(await repo.activate(p.tenantId, p.patientId)).toBe(false);
    expect((await repo.discharge(p.tenantId, p.patientId))?.status).toBe("alta");
    expect(await repo.activate(p.tenantId, p.patientId)).toBe(false);
    expect((await repo.get(p.tenantId, p.patientId))?.status).toBe("alta");
  });

  it("no crea dos veces el mismo paciente", async () => {
    const p = patient(newId("ten"));
    await repo.create(p);
    await expect(repo.create(p)).rejects.toThrow();
  });

  it("otro tenant no ve ni puede modificar el paciente", async () => {
    const p = patient(newId("ten"));
    await repo.create(p);
    const other = newId("ten");
    expect(await repo.get(other, p.patientId)).toBeUndefined();
    expect(await repo.updateContact(other, p.patientId, { name: "Intruso" })).toBeUndefined();
    expect(await repo.discharge(other, p.patientId)).toBeUndefined();
    expect(await repo.activate(other, p.patientId)).toBe(false);
    expect((await repo.list(other)).items).toHaveLength(0);
    expect(await repo.get(p.tenantId, p.patientId)).toEqual(p);
  });

  it("lista paginada, con filtro por estado, sin repetir ni saltar y solo del tenant", async () => {
    const t = newId("ten");
    const mine = [
      ...Array.from({ length: 5 }, () => patient(t)),
      ...Array.from({ length: 3 }, () => patient(t, { status: "activo" })),
    ];
    for (const p of mine) await repo.create(p);
    await repo.create(patient(newId("ten")));

    const seen: string[] = [];
    let after: string | undefined;
    do {
      const page = await repo.list(t, { limit: 3, after });
      seen.push(...page.items.map((p) => p.patientId));
      after = page.lastPatientId;
    } while (after);
    expect(seen.sort()).toEqual(mine.map((p) => p.patientId).sort());

    const activos: string[] = [];
    after = undefined;
    do {
      const page = await repo.list(t, { limit: 2, status: "activo", after });
      expect(page.items.every((p) => p.status === "activo" && p.tenantId === t)).toBe(true);
      activos.push(...page.items.map((p) => p.patientId));
      after = page.lastPatientId;
    } while (after);
    expect(activos).toHaveLength(3);
  });

  it("un cursor con el id de un paciente de otro tenant no revela datos de ese tenant", async () => {
    const a = newId("ten");
    const b = newId("ten");
    const pa = patient(a);
    await repo.create(pa);
    await repo.create(patient(b));
    const page = await repo.list(b, { after: pa.patientId });
    expect(page.items.every((p) => p.tenantId === b)).toBe(true);
  });
});
