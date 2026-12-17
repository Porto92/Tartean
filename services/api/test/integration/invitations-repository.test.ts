import { beforeAll, describe, expect, it } from "vitest";
import { newId, type Invitation } from "@tartean/domain";
import { createDocumentClient } from "../../src/data/client.js";
import { InvitationNotPendingError, InvitationsRepository } from "../../src/data/invitations-repository.js";
import { TenantsRepository } from "../../src/data/tenants-repository.js";
import { ensureTable } from "./table.js";

const endpoint = process.env.AWS_ENDPOINT_URL;
const table = process.env.TARTEAN_TABLE ?? "tartean-local";

describe.skipIf(!endpoint)("invitaciones y tenants (emulador)", () => {
  const db = createDocumentClient();
  const invitations = new InvitationsRepository(db, table);
  const tenants = new TenantsRepository(db, table);
  beforeAll(() => ensureTable(table));

  const invitation = (tenantId: string): Invitation => ({
    tenantId,
    invitationId: newId("inv"),
    patientId: newId("pat"),
    email: "ficticio@example.com",
    secretHash: "a".repeat(64),
    status: "pendiente",
    createdBy: newId("pro"),
    createdAt: "2026-12-17T10:00:00.000Z",
    expiresAt: "2026-12-24T10:00:00.000Z",
  });

  it("marca como usada solo una vez y se puede liberar", async () => {
    const i = invitation(newId("ten"));
    await invitations.create(i);
    await invitations.markUsed(i.tenantId, i.invitationId, "2026-12-18T10:00:00.000Z");
    await expect(invitations.markUsed(i.tenantId, i.invitationId, "2026-12-18T10:00:01.000Z")).rejects.toBeInstanceOf(InvitationNotPendingError);
    await invitations.release(i.tenantId, i.invitationId);
    expect((await invitations.get(i.tenantId, i.invitationId))?.status).toBe("pendiente");
  });

  it("otro tenant no ve la invitación", async () => {
    const i = invitation(newId("ten"));
    await invitations.create(i);
    expect(await invitations.get(newId("ten"), i.invitationId)).toBeUndefined();
  });

  it("crea tenant y primer profesional juntos; otro tenant no ve al profesional", async () => {
    const tenantId = newId("ten");
    const professionalId = newId("pro");
    const now = new Date().toISOString();
    await tenants.createWithFirstProfessional(
      { tenantId, name: "Consulta Ficticia", plan: "basico", createdAt: now },
      { tenantId, professionalId, name: "Profesional Ficticia", email: "pro@example.com", specialty: "fisioterapia", role: "admin_clinica", createdAt: now },
    );
    expect((await tenants.getTenant(tenantId))?.name).toBe("Consulta Ficticia");
    expect(await tenants.getProfessional(newId("ten"), professionalId)).toBeUndefined();
  });
});
