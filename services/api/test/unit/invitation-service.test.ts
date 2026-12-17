import { beforeEach, describe, expect, it } from "vitest";
import { newId, type Invitation } from "@tartean/domain";
import { InvitationError, InvitationService } from "../../src/auth/invitation-service.js";
import { IdentityAlreadyExistsError, type IdentityProvider, type NewIdentity } from "../../src/auth/identity-provider.js";
import { decodeInvitationToken, encodeInvitationToken } from "../../src/auth/invitation-token.js";
import { InvitationNotPendingError, type InvitationsStore } from "../../src/data/invitations-repository.js";

class MemoryStore implements InvitationsStore {
  items = new Map<string, Invitation>();
  async create(i: Invitation) { this.items.set(`${i.tenantId}/${i.invitationId}`, { ...i }); }
  async get(t: string, id: string) { const i = this.items.get(`${t}/${id}`); return i && { ...i }; }
  async markUsed(t: string, id: string, at: string) {
    const i = this.items.get(`${t}/${id}`);
    if (!i || i.status !== "pendiente") throw new InvitationNotPendingError();
    i.status = "usada"; i.usedAt = at;
  }
  async release(t: string, id: string) {
    const i = this.items.get(`${t}/${id}`)!;
    i.status = "pendiente"; delete i.usedAt;
  }
  async revokePendingForPatient(t: string, p: string, except?: string) {
    let n = 0;
    for (const i of this.items.values()) if (i.tenantId === t && i.patientId === p && i.status === "pendiente" && i.invitationId !== except) { i.status = "revocada"; n++; }
    return n;
  }
}

class FakeIdentity implements IdentityProvider {
  created: NewIdentity[] = [];
  failWith?: Error;
  async createIdentity(identity: NewIdentity) {
    if (this.failWith) throw this.failWith;
    this.created.push(identity);
    return { userId: `user-${this.created.length}` };
  }
}

const clockAt = (iso: string) => ({ now: () => new Date(iso) });
const PASSWORD = "Contraseña1Segura";

describe("InvitationService", () => {
  const tenantId = newId("ten");
  const patientId = newId("pat");
  let store: MemoryStore;
  let identity: FakeIdentity;
  let service: InvitationService;

  beforeEach(() => {
    store = new MemoryStore();
    identity = new FakeIdentity();
    service = new InvitationService(store, identity, clockAt("2026-12-17T10:00:00Z"));
  });

  const invite = () => service.create({ tenantId, patientId, email: "Paciente.Ficticio@example.com", createdBy: newId("pro") });

  it("crea una invitación que caduca en 7 días y guarda solo el hash del secreto", async () => {
    const { token, expiresAt, invitationId } = await invite();
    expect(expiresAt).toBe("2026-12-24T10:00:00.000Z");
    const decoded = decodeInvitationToken(token)!;
    const stored = await store.get(tenantId, invitationId);
    expect(JSON.stringify(stored)).not.toContain(decoded.secret);
    expect(stored?.email).toBe("paciente.ficticio@example.com");
  });

  it("activa la cuenta del paciente con su rol, tenant y perfil", async () => {
    const { token } = await invite();
    await service.accept(token, PASSWORD);
    expect(identity.created).toEqual([
      { email: "paciente.ficticio@example.com", tenantId, role: "paciente", profileId: patientId, password: PASSWORD },
    ]);
  });

  it("no permite usar dos veces la misma invitación", async () => {
    const { token } = await invite();
    await service.accept(token, PASSWORD);
    await expect(service.accept(token, PASSWORD)).rejects.toMatchObject({ problem: "usada" });
    expect(identity.created).toHaveLength(1);
  });

  it("rechaza una invitación caducada", async () => {
    const { token } = await invite();
    const later = new InvitationService(store, identity, clockAt("2026-12-24T10:00:01Z"));
    await expect(later.accept(token, PASSWORD)).rejects.toMatchObject({ problem: "caducada" });
  });

  it("rechaza un secreto falso sin revelar si la invitación existe", async () => {
    const { token } = await invite();
    const d = decodeInvitationToken(token)!;
    const forged = encodeInvitationToken({ ...d, secret: "A".repeat(43) });
    await expect(service.accept(forged, PASSWORD)).rejects.toMatchObject({ problem: "invalida" });
    await expect(service.accept("basura", PASSWORD)).rejects.toBeInstanceOf(InvitationError);
  });

  it("no deja usar una invitación con el tenant cambiado en el token", async () => {
    const { token } = await invite();
    const d = decodeInvitationToken(token)!;
    const otherTenant = encodeInvitationToken({ ...d, tenantId: newId("ten") });
    await expect(service.accept(otherTenant, PASSWORD)).rejects.toMatchObject({ problem: "invalida" });
  });

  it("si no se puede crear la cuenta, la invitación vuelve a estar disponible", async () => {
    const { token, invitationId } = await invite();
    identity.failWith = new IdentityAlreadyExistsError("existe");
    await expect(service.accept(token, PASSWORD)).rejects.toBeInstanceOf(IdentityAlreadyExistsError);
    expect((await store.get(tenantId, invitationId))?.status).toBe("pendiente");
  });

  it("al reenviar, solo sirve la última invitación", async () => {
    const first = await invite();
    const second = await invite();
    await expect(service.accept(first.token, PASSWORD)).rejects.toMatchObject({ problem: "revocada" });
    await service.accept(second.token, PASSWORD);
    expect(identity.created).toHaveLength(1);
  });

  it("prepare no guarda nada y el token corresponde a la invitación preparada", async () => {
    const { invitation, response } = service.prepare({ tenantId, patientId, email: "X@example.com", createdBy: newId("pro") });
    expect(store.items.size).toBe(0);
    expect(decodeInvitationToken(response.token)?.invitationId).toBe(invitation.invitationId);
    expect(invitation.email).toBe("x@example.com");
  });
});
