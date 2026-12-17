import { describe, expect, it, vi } from "vitest";
import { newId, type Patient } from "@tartean/domain";
import { makeHandler, type InvitationsPort } from "../../src/handlers/patients.js";
import type { PatientsStore } from "../../src/data/patients-repository.js";
import { InvitationService } from "../../src/auth/invitation-service.js";
import { InvitationNotPendingError, type InvitationsStore } from "../../src/data/invitations-repository.js";
import type { IdentityProvider } from "../../src/auth/identity-provider.js";
import type { Invitation } from "@tartean/domain";

/** Repositorio en memoria con la misma semántica que el real (tenant + id, orden por id). */
function fakeStore() {
  const items = new Map<string, Patient>();
  const invitationsCreated: Invitation[] = [];
  const k = (t: string, id: string) => `${t}/${id}`;
  const store: PatientsStore = {
    async create(p) { items.set(k(p.tenantId, p.patientId), p); },
    async createWithInvitation(p, i) {
      if (i.tenantId !== p.tenantId || i.patientId !== p.patientId) throw new Error("invitación de otro paciente");
      items.set(k(p.tenantId, p.patientId), p);
      invitationsCreated.push(i);
    },
    async get(t, id) { return items.get(k(t, id)); },
    async list(t, o = {}) {
      const all = [...items.values()]
        .filter((p) => p.tenantId === t && (!o.status || p.status === o.status))
        .sort((a, b) => a.patientId.localeCompare(b.patientId))
        .filter((p) => !o.after || p.patientId > o.after);
      const items_ = all.slice(0, o.limit ?? 50);
      return { items: items_, lastPatientId: all.length > items_.length ? items_.at(-1)!.patientId : undefined };
    },
    async updateContact(t, id, c) {
      const p = items.get(k(t, id));
      if (!p) return undefined;
      const u = { ...p, ...Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined)) };
      items.set(k(t, id), u);
      return u;
    },
    async discharge(t, id, at) {
      const p = items.get(k(t, id));
      if (!p) return undefined;
      const u = { ...p, status: "alta" as const, dischargedAt: p.dischargedAt ?? at };
      items.set(k(t, id), u);
      return u;
    },
    async activate(t, id) {
      const p = items.get(k(t, id));
      if (!p || p.status !== "invitado") return false;
      items.set(k(t, id), { ...p, status: "activo" });
      return true;
    },
  };
  return { store, items, invitationsCreated };
}

const A = "ten_" + "a".repeat(32);
const B = "ten_" + "b".repeat(32);
const fixed = () => new Date("2026-12-17T10:00:00Z");

function setup(fictitiousOnly = true) {
  const { store, items, invitationsCreated } = fakeStore();
  const create = vi.fn(async (i: { tenantId: string; patientId: string; email: string; createdBy: string }) => ({
    invitationId: newId("inv"),
    expiresAt: "2026-12-24T10:00:00.000Z",
    token: "token-ficticio-" + i.patientId,
  }));
  const prepare = vi.fn((i: { tenantId: string; patientId: string; email: string; createdBy: string }) => {
    const invitation: Invitation = {
      ...i,
      email: i.email.toLowerCase(),
      invitationId: newId("inv"),
      secretHash: "a".repeat(64),
      status: "pendiente",
      createdAt: "2026-12-17T10:00:00.000Z",
      expiresAt: "2026-12-24T10:00:00.000Z",
    };
    return { invitation, response: { invitationId: invitation.invitationId, expiresAt: invitation.expiresAt, token: "token-ficticio-" + i.patientId } };
  });
  const invitations: InvitationsPort = { create, prepare };
  const handler = makeHandler(store, invitations, { fictitiousOnly, clock: fixed });
  return { store, items, create, prepare, invitationsCreated, handler };
}

interface Opts { tenant?: string; role?: string; profileId?: string; id?: string; body?: unknown; query?: Record<string, string> }
function ev(routeKey: string, opts: Opts = {}) {
  const role = opts.role ?? "profesional";
  const [method, path] = routeKey.split(" ");
  return {
    routeKey,
    rawPath: path,
    queryStringParameters: opts.query,
    pathParameters: opts.id ? { id: opts.id } : undefined,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    requestContext: {
      http: { method, path },
      authorizer: {
        jwt: {
          claims: {
            sub: "cognito-sub-ficticio",
            "custom:tenantId": opts.tenant ?? A,
            "custom:role": role,
            "custom:profileId": opts.profileId ?? (role === "paciente" ? newId("pat") : newId("pro")),
          },
        },
      },
    },
  } as never;
}
const run = async (h: ReturnType<typeof makeHandler>, e: never) => {
  const r = (await h(e)) as { statusCode: number; body: string };
  return { status: r.statusCode, body: JSON.parse(r.body) };
};

const mk = (tenantId: string, over: Partial<Patient> = {}): Patient => ({
  tenantId,
  patientId: newId("pat"),
  name: "Paciente Ficticia",
  email: "ficticia@example.com",
  fictitious: true,
  status: "invitado",
  createdAt: "2026-12-01T10:00:00.000Z",
  ...over,
});
const newBody = { name: "Marta Ficticia", email: "Marta.Ficticia@example.com", birthYear: 1985, fictitious: true };

describe("handler de pacientes", () => {
  it("401 sin token válido", async () => {
    const { handler } = setup();
    const e = { routeKey: "GET /patients", requestContext: { http: {}, authorizer: { jwt: { claims: {} } } } } as never;
    expect((await run(handler, e)).status).toBe(401);
  });

  describe("alta", () => {
    it("crea el paciente en estado invitado con el tenant del token y devuelve el token de invitación", async () => {
      const { handler, items, prepare, invitationsCreated } = setup();
      const pro = newId("pro");
      const r = await run(handler, ev("POST /patients", { body: newBody, profileId: pro }));
      expect(r.status).toBe(201);
      expect(r.body.patient).toMatchObject({ tenantId: A, status: "invitado", fictitious: true, email: "marta.ficticia@example.com" });
      expect(r.body.invitation.token).toContain(r.body.patient.patientId);
      expect(prepare).toHaveBeenCalledWith({ tenantId: A, patientId: r.body.patient.patientId, email: "Marta.Ficticia@example.com", createdBy: pro });
      // Paciente e invitación se guardan en la misma operación.
      expect(invitationsCreated.map((i) => i.patientId)).toEqual([r.body.patient.patientId]);
      expect(items.size).toBe(1);
    });

    it("ignora un tenantId del cuerpo: es un error (strict) y nada se crea", async () => {
      const { handler, items } = setup();
      const r = await run(handler, ev("POST /patients", { body: { ...newBody, tenantId: B } }));
      expect(r.status).toBe(400);
      expect(items.size).toBe(0);
    });

    it("rechaza sin fictitious: true mientras TARTEAN_FICTITIOUS_ONLY esté activo", async () => {
      const { handler, items } = setup(true);
      expect((await run(handler, ev("POST /patients", { body: { ...newBody, fictitious: false } }))).status).toBe(400);
      expect((await run(handler, ev("POST /patients", { body: { name: "X", email: "x@example.com" } }))).status).toBe(400);
      expect(items.size).toBe(0);
    });

    it("sin la restricción se admite fictitious false", async () => {
      const { handler } = setup(false);
      const r = await run(handler, ev("POST /patients", { body: { ...newBody, fictitious: false } }));
      expect(r.status).toBe(201);
      expect(r.body.patient.fictitious).toBe(false);
    });

    it("valida el cuerpo: email obligatorio y válido", async () => {
      const { handler } = setup();
      expect((await run(handler, ev("POST /patients", { body: { name: "X", fictitious: true } }))).status).toBe(400);
      expect((await run(handler, ev("POST /patients", { body: { ...newBody, email: "no-es-email" } }))).status).toBe(400);
    });
  });

  describe("listado", () => {
    it("solo lista los del tenant y filtra por estado", async () => {
      const { handler, store } = setup();
      await store.create(mk(A));
      await store.create(mk(A, { status: "activo" }));
      await store.create(mk(B));
      expect((await run(handler, ev("GET /patients"))).body.items).toHaveLength(2);
      const activos = await run(handler, ev("GET /patients", { query: { status: "activo" } }));
      expect(activos.body.items).toHaveLength(1);
      expect((await run(handler, ev("GET /patients", { query: { status: "inventado" } }))).status).toBe(400);
    });

    it("pagina con cursor opaco que no contiene la clave de DynamoDB", async () => {
      const { handler, store } = setup();
      for (let i = 0; i < 5; i++) await store.create(mk(A));
      const p1 = await run(handler, ev("GET /patients", { query: { limit: "2" } }));
      expect(p1.body.items).toHaveLength(2);
      const cursor: string = p1.body.cursor;
      expect(cursor).toBeTruthy();
      expect(cursor).not.toContain("TENANT#");
      expect(Buffer.from(cursor, "base64url").toString()).not.toContain("TENANT#");
      const p2 = await run(handler, ev("GET /patients", { query: { limit: "2", cursor } }));
      const p3 = await run(handler, ev("GET /patients", { query: { limit: "2", cursor: p2.body.cursor } }));
      expect(p3.body.items).toHaveLength(1);
      expect(p3.body.cursor).toBeUndefined();
      const ids = [...p1.body.items, ...p2.body.items, ...p3.body.items].map((p: Patient) => p.patientId);
      expect(new Set(ids).size).toBe(5);
    });

    it("un cursor de otro tenant no deja ver datos ajenos", async () => {
      const { handler, store } = setup();
      for (let i = 0; i < 3; i++) await store.create(mk(B));
      await store.create(mk(A));
      const pB = await run(handler, ev("GET /patients", { tenant: B, query: { limit: "1" } }));
      const r = await run(handler, ev("GET /patients", { tenant: A, query: { cursor: pB.body.cursor } }));
      expect(r.status).toBe(200);
      expect(r.body.items.every((p: Patient) => p.tenantId === A)).toBe(true);
    });

    it.each([
      ["basura", "%%%no-base64%%%"],
      ["no es JSON", Buffer.from("hola").toString("base64url")],
      ["clave en claro", Buffer.from(JSON.stringify({ PK: "TENANT#" + B, SK: "PATIENT#x" })).toString("base64url")],
      ["id mal formado", Buffer.from(JSON.stringify({ p: "pat_1" })).toString("base64url")],
      ["campos extra", Buffer.from(JSON.stringify({ p: newId("pat"), PK: "x" })).toString("base64url")],
    ])("cursor manipulado (%s) -> 400", async (_n, cursor) => {
      const { handler } = setup();
      expect((await run(handler, ev("GET /patients", { query: { cursor } }))).status).toBe(400);
    });
  });

  describe("ficha, contacto, alta y reenvío", () => {
    it("GET devuelve la ficha del tenant; de otro tenant o inexistente, 404", async () => {
      const { handler, store } = setup();
      const p = mk(A);
      await store.create(p);
      expect((await run(handler, ev("GET /patients/{id}", { id: p.patientId }))).body.name).toBe(p.name);
      expect((await run(handler, ev("GET /patients/{id}", { id: p.patientId, tenant: B }))).status).toBe(404);
      expect((await run(handler, ev("GET /patients/{id}", { id: newId("pat") }))).status).toBe(404);
      expect((await run(handler, ev("GET /patients/{id}", { id: "pat_zzz" }))).status).toBe(400);
    });

    it("PATCH cambia datos de contacto y no admite estado ni tenant", async () => {
      const { handler, store } = setup();
      const p = mk(A);
      await store.create(p);
      const r = await run(handler, ev("PATCH /patients/{id}", { id: p.patientId, body: { name: "Nombre Nuevo", birthYear: 1990 } }));
      expect(r.body).toMatchObject({ name: "Nombre Nuevo", birthYear: 1990, status: "invitado" });
      for (const body of [{ status: "alta" }, { tenantId: B }, {}, { fictitious: false }]) {
        expect((await run(handler, ev("PATCH /patients/{id}", { id: p.patientId, body }))).status).toBe(400);
      }
    });

    it("PATCH: el email solo cambia mientras está invitado", async () => {
      const { handler, store } = setup();
      const inv = mk(A);
      const act = mk(A, { status: "activo" });
      await store.create(inv);
      await store.create(act);
      expect((await run(handler, ev("PATCH /patients/{id}", { id: inv.patientId, body: { email: "Nuevo@Example.com" } }))).body.email).toBe("nuevo@example.com");
      expect((await run(handler, ev("PATCH /patients/{id}", { id: act.patientId, body: { email: "otro@example.com" } }))).status).toBe(409);
    });

    it("PATCH de otro tenant -> 404 y no modifica", async () => {
      const { handler, store } = setup();
      const p = mk(A);
      await store.create(p);
      const r = await run(handler, ev("PATCH /patients/{id}", { id: p.patientId, tenant: B, body: { name: "Intruso" } }));
      expect(r.status).toBe(404);
      expect((await store.get(A, p.patientId))?.name).toBe(p.name);
    });

    it("alta clínica: pasa a alta, es idempotente y no borra; otro tenant 404", async () => {
      const { handler, store, items } = setup();
      const p = mk(A, { status: "activo" });
      await store.create(p);
      expect((await run(handler, ev("POST /patients/{id}/discharge", { id: p.patientId, tenant: B }))).status).toBe(404);
      expect((await store.get(A, p.patientId))?.status).toBe("activo");
      for (let i = 0; i < 2; i++) {
        const r = await run(handler, ev("POST /patients/{id}/discharge", { id: p.patientId }));
        expect(r.body.status).toBe("alta");
        // La fecha del alta es la del reloj del servidor y no cambia al repetir.
        expect(r.body.dischargedAt).toBe("2026-12-17T10:00:00.000Z");
      }
      expect(items.size).toBe(1);
    });

    it("no hay ruta para borrar pacientes", async () => {
      const { handler, store } = setup();
      const p = mk(A);
      await store.create(p);
      expect((await run(handler, ev("DELETE /patients/{id}", { id: p.patientId }))).status).toBe(405);
      expect(await store.get(A, p.patientId)).toBeDefined();
    });

    it("reenvía la invitación solo a pacientes invitados", async () => {
      const { handler, store, create } = setup();
      const inv = mk(A);
      const act = mk(A, { status: "activo" });
      await store.create(inv);
      await store.create(act);
      const r = await run(handler, ev("POST /patients/{id}/invitations", { id: inv.patientId }));
      expect(r.status).toBe(201);
      expect(r.body.invitation.token).toBeTruthy();
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: A, patientId: inv.patientId, email: inv.email }));
      expect((await run(handler, ev("POST /patients/{id}/invitations", { id: act.patientId }))).status).toBe(409);
      expect((await run(handler, ev("POST /patients/{id}/invitations", { id: inv.patientId, tenant: B }))).status).toBe(404);
    });
  });

  describe("permisos", () => {
    it("admin_clinica gestiona pacientes de su tenant", async () => {
      const { handler } = setup();
      expect((await run(handler, ev("POST /patients", { role: "admin_clinica", body: newBody }))).status).toBe(201);
    });

    it("un paciente lee su propia ficha", async () => {
      const { handler, store } = setup();
      const p = mk(A, { status: "activo" });
      await store.create(p);
      const r = await run(handler, ev("GET /patients/{id}", { role: "paciente", profileId: p.patientId, id: p.patientId }));
      expect(r.status).toBe(200);
      expect(r.body.patientId).toBe(p.patientId);
    });

    it("un paciente no ve la de otro (403), ni lista, crea, modifica, da el alta ni reenvía", async () => {
      const { handler, store } = setup();
      const me = mk(A, { status: "activo" });
      const other = mk(A, { status: "activo" });
      await store.create(me);
      await store.create(other);
      const asMe = { role: "paciente", profileId: me.patientId };
      expect((await run(handler, ev("GET /patients/{id}", { ...asMe, id: other.patientId }))).status).toBe(403);
      expect((await run(handler, ev("GET /patients", asMe))).status).toBe(403);
      expect((await run(handler, ev("POST /patients", { ...asMe, body: newBody }))).status).toBe(403);
      expect((await run(handler, ev("PATCH /patients/{id}", { ...asMe, id: me.patientId, body: { name: "X" } }))).status).toBe(403);
      expect((await run(handler, ev("POST /patients/{id}/discharge", { ...asMe, id: me.patientId }))).status).toBe(403);
      expect((await run(handler, ev("POST /patients/{id}/invitations", { ...asMe, id: me.patientId }))).status).toBe(403);
      expect((await store.get(A, me.patientId))?.status).toBe("activo");
    });

    it("un paciente con el id de otro tenant tampoco ve nada de ese tenant (404 con su propio id inexistente)", async () => {
      const { handler, store } = setup();
      const p = mk(A, { status: "activo" });
      await store.create(p);
      const r = await run(handler, ev("GET /patients/{id}", { role: "paciente", tenant: B, profileId: p.patientId, id: p.patientId }));
      expect(r.status).toBe(404);
    });
  });
});

describe("activación del paciente al aceptar la invitación", () => {
  class MemInvitations implements InvitationsStore {
    items = new Map<string, Invitation>();
    async create(i: Invitation) { this.items.set(`${i.tenantId}/${i.invitationId}`, { ...i }); }
    async get(t: string, id: string) { const i = this.items.get(`${t}/${id}`); return i && { ...i }; }
    async markUsed(t: string, id: string, at: string) {
      const i = this.items.get(`${t}/${id}`);
      if (!i || i.status !== "pendiente") throw new InvitationNotPendingError();
      i.status = "usada"; i.usedAt = at;
    }
    async release(t: string, id: string) { const i = this.items.get(`${t}/${id}`)!; i.status = "pendiente"; delete i.usedAt; }
    async revokePendingForPatient(t: string, p: string, except?: string) {
      let n = 0;
      for (const i of this.items.values()) if (i.tenantId === t && i.patientId === p && i.status === "pendiente" && i.invitationId !== except) { i.status = "revocada"; n++; }
      return n;
    }
  }
  const identity: IdentityProvider = { createIdentity: async () => ({ userId: "u1" }) };
  const PASSWORD = "Contraseña1Segura";

  it("el alta y el aceptar de punta a punta dejan al paciente activo", async () => {
    const { store, handler: _h } = setup();
    void _h;
    const invStore = new MemInvitations();
    const service = new InvitationService(invStore, identity, { now: fixed }, {
      onAccepted: async ({ tenantId, patientId }) => void (await store.activate(tenantId, patientId)),
    });
    // El alta atómica guarda la invitación junto al paciente: aquí, en el almacén de invitaciones del servicio.
    const atomic = { ...store, createWithInvitation: async (p: Patient, i: Invitation) => { await store.create(p); await invStore.create(i); } };
    const handler = makeHandler(atomic, service, { fictitiousOnly: true, clock: fixed });
    const created = await run(handler, ev("POST /patients", { body: newBody }));
    const { patientId } = created.body.patient;
    expect((await store.get(A, patientId))?.status).toBe("invitado");
    await service.accept(created.body.invitation.token, PASSWORD);
    expect((await store.get(A, patientId))?.status).toBe("activo");
  });

  it("no reactiva a un paciente dado de alta", async () => {
    const { store } = setup();
    const p = mk(A, { status: "alta" });
    await store.create(p);
    expect(await store.activate(A, p.patientId)).toBe(false);
    expect((await store.get(A, p.patientId))?.status).toBe("alta");
  });

  it("si activar falla, la cuenta se crea igualmente y la aceptación no falla", async () => {
    const invStore = new MemInvitations();
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const service = new InvitationService(invStore, identity, { now: fixed }, { onAccepted: async () => { throw new Error("fallo"); } });
    const { token } = await service.create({ tenantId: A, patientId: newId("pat"), email: "p@example.com", createdBy: newId("pro") });
    await expect(service.accept(token, PASSWORD)).resolves.toEqual({ email: "p@example.com" });
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});
