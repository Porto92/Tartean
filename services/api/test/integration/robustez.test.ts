import { beforeAll, describe, expect, it } from "vitest";
import { newId, type Invitation, type Patient } from "@tartean/domain";
import { createDocumentClient } from "../../src/data/client.js";
import { InvitationsRepository } from "../../src/data/invitations-repository.js";
import { PatientsRepository } from "../../src/data/patients-repository.js";
import { ensureTable } from "./table.js";

/** Issue #35: alta atómica, revocación de invitaciones y fecha de alta clínica. Contra AWS Emulator. */
const endpoint = process.env.AWS_ENDPOINT_URL;
const table = process.env.TARTEAN_TABLE ?? "tartean-local";

describe.skipIf(!endpoint)("robustez de pacientes e invitaciones (emulador)", () => {
  const db = createDocumentClient();
  const patients = new PatientsRepository(db, table);
  const invitations = new InvitationsRepository(db, table);
  beforeAll(() => ensureTable(table));

  const patient = (tenantId: string): Patient => ({
    tenantId,
    patientId: newId("pat"),
    name: "Paciente Ficticio",
    email: "ficticio@example.com",
    fictitious: true,
    status: "invitado",
    createdAt: "2026-12-17T10:00:00.000Z",
  });
  const invitation = (p: Patient): Invitation => ({
    tenantId: p.tenantId,
    invitationId: newId("inv"),
    patientId: p.patientId,
    email: "ficticio@example.com",
    secretHash: "b".repeat(64),
    status: "pendiente",
    createdBy: newId("pro"),
    createdAt: "2026-12-17T10:00:00.000Z",
    expiresAt: "2026-12-24T10:00:00.000Z",
  });

  it("alta atómica: paciente e invitación se guardan juntos", async () => {
    const p = patient(newId("ten"));
    const i = invitation(p);
    await patients.createWithInvitation(p, i);
    expect(await patients.get(p.tenantId, p.patientId)).toBeDefined();
    expect((await invitations.get(p.tenantId, i.invitationId))?.status).toBe("pendiente");
  });

  it("si la transacción falla, no queda ni paciente ni invitación", async () => {
    const p = patient(newId("ten"));
    const existing = invitation(p);
    await invitations.create(existing);
    // Misma invitación ya existente → la transacción se cancela entera.
    await expect(patients.createWithInvitation(p, existing)).rejects.toThrow();
    expect(await patients.get(p.tenantId, p.patientId)).toBeUndefined();
  });

  it("revoca las pendientes del paciente salvo la nueva, sin tocar otros pacientes ni tenants", async () => {
    const p = patient(newId("ten"));
    const old1 = invitation(p);
    const old2 = invitation(p);
    const fresh = invitation(p);
    const otherPatient = invitation(patient(p.tenantId));
    const otherTenant = { ...invitation(patient(newId("ten"))), patientId: p.patientId };
    for (const i of [old1, old2, fresh, otherPatient, otherTenant]) await invitations.create(i);
    expect(await invitations.revokePendingForPatient(p.tenantId, p.patientId, fresh.invitationId)).toBe(2);
    expect((await invitations.get(p.tenantId, old1.invitationId))?.status).toBe("revocada");
    expect((await invitations.get(p.tenantId, fresh.invitationId))?.status).toBe("pendiente");
    expect((await invitations.get(otherPatient.tenantId, otherPatient.invitationId))?.status).toBe("pendiente");
    expect((await invitations.get(otherTenant.tenantId, otherTenant.invitationId))?.status).toBe("pendiente");
  });

  it("el alta clínica guarda la primera fecha aunque se repita", async () => {
    const p = patient(newId("ten"));
    await patients.create(p);
    await patients.discharge(p.tenantId, p.patientId, "2027-01-10T10:00:00.000Z");
    const again = await patients.discharge(p.tenantId, p.patientId, "2027-02-01T10:00:00.000Z");
    expect(again?.dischargedAt).toBe("2027-01-10T10:00:00.000Z");
  });
});
