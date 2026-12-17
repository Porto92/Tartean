import { beforeEach, describe, expect, it } from "vitest";
import { CATALOG_TENANT_ID, newId, type Plan, type PlanTemplate } from "@tartean/domain";
import { makePlansHandler, patientDirectory, type ExerciseLookup, type PatientDirectory } from "../../src/handlers/plans.js";
import { PlanVersionConflictError, type CurrentPlanPointer, type PlansStore } from "../../src/data/plans-repository.js";

/** Almacén en memoria con las mismas reglas que el repositorio real (versiones inmutables, puntero condicional). */
class MemoryPlans implements PlansStore {
  versions = new Map<string, Plan>();
  pointers = new Map<string, CurrentPlanPointer>();
  templates = new Map<string, PlanTemplate>();
  private vk = (t: string, p: string, pl: string, v: number) => `${t}/${p}/${pl}/${v}`;
  async createPlan(plan: Plan) {
    this.versions.set(this.vk(plan.tenantId, plan.patientId, plan.planId, 1), plan);
    this.pointers.set(`${plan.tenantId}/${plan.patientId}`, { planId: plan.planId, version: 1 });
  }
  async addVersion(plan: Plan) {
    const ptr = this.pointers.get(`${plan.tenantId}/${plan.patientId}`);
    const k = this.vk(plan.tenantId, plan.patientId, plan.planId, plan.version);
    if (!ptr || ptr.planId !== plan.planId || ptr.version !== plan.version - 1 || this.versions.has(k)) throw new PlanVersionConflictError();
    this.versions.set(k, plan);
    ptr.version = plan.version;
  }
  async getCurrentPointer(t: string, p: string) { const x = this.pointers.get(`${t}/${p}`); return x && { ...x }; }
  async getVersion(t: string, p: string, pl: string, v: number) { return this.versions.get(this.vk(t, p, pl, v)); }
  async listVersions(t: string, p: string, pl: string) {
    return [...this.versions.values()].filter((x) => x.tenantId === t && x.patientId === p && x.planId === pl).sort((a, b) => a.version - b.version);
  }
  async createTemplate(t: PlanTemplate) { this.templates.set(`${t.tenantId}/${t.templateId}`, t); }
  async getTemplate(t: string, id: string) { return this.templates.get(`${t}/${id}`); }
  async listTemplates(t: string) { return [...this.templates.values()].filter((x) => x.tenantId === t); }
}

const A = newId("ten");
const B = newId("ten");
const ownExercise = newId("exe");
const catalogExercise = newId("exe");
const archivedExercise = newId("exe");
const otherTenantExercise = newId("exe");

const exercises: ExerciseLookup = {
  async get(tenantId, id) {
    if (tenantId === A && id === ownExercise) return { archived: false };
    if (tenantId === A && id === archivedExercise) return { archived: true };
    if (tenantId === B && id === otherTenantExercise) return { archived: false };
    if (tenantId === CATALOG_TENANT_ID && id === catalogExercise) return { archived: false };
    return undefined;
  },
};
const patients: PatientDirectory = { exists: async () => true };

function ev(routeKey: string, o: { tenant?: string; role?: string; profileId?: string; id?: string; planId?: string; body?: unknown } = {}) {
  const role = o.role ?? "profesional";
  return {
    routeKey,
    pathParameters: { ...(o.id ? { id: o.id } : {}), ...(o.planId ? { planId: o.planId } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
    requestContext: {
      http: { method: routeKey.split(" ")[0] },
      authorizer: { jwt: { claims: { sub: "cognito-sub-ficticio", "custom:tenantId": o.tenant ?? A, "custom:role": role, "custom:profileId": o.profileId ?? (role === "paciente" ? newId("pat") : newId("pro")) } } },
    },
  } as never;
}

const item = (exerciseId: string) => ({ exerciseId, sets: 3, reps: 12, weekdays: [1, 3, 5] });
const planBody = (items = [item(ownExercise), item(catalogExercise)]) => ({ startsOn: "2027-01-04", items });

describe("handler de pautas", () => {
  let store: MemoryPlans;
  let h: ReturnType<typeof makePlansHandler>;
  const patientId = newId("pat");
  const run = async (e: never) => {
    const r = (await h(e)) as { statusCode: number; body: string };
    return { status: r.statusCode, body: JSON.parse(r.body) };
  };

  beforeEach(() => {
    store = new MemoryPlans();
    h = makePlansHandler({ plans: store, exercises, patients, now: () => new Date("2026-12-17T10:00:00Z") });
  });

  it("crea la versión 1 con tenant y autor del token", async () => {
    const r = await run(ev("POST /patients/{id}/plans", { id: patientId, body: planBody() }));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ tenantId: A, patientId, version: 1 });
    expect(r.body.createdBy).toMatch(/^pro_/);
  });

  it("rechaza ejercicios inexistentes, archivados o de otro tenant", async () => {
    for (const bad of [newId("exe"), archivedExercise, otherTenantExercise]) {
      const r = await run(ev("POST /patients/{id}/plans", { id: patientId, body: planBody([item(bad)]) }));
      expect(r.status).toBe(400);
    }
  });

  it("rechaza fechas incoherentes y campos de más", async () => {
    expect((await run(ev("POST /patients/{id}/plans", { id: patientId, body: { ...planBody(), endsOn: "2026-01-01" } }))).status).toBe(400);
    expect((await run(ev("POST /patients/{id}/plans", { id: patientId, body: { ...planBody(), tenantId: B } }))).status).toBe(400);
  });

  it("una edición crea versión nueva y conserva la anterior", async () => {
    const v1 = (await run(ev("POST /patients/{id}/plans", { id: patientId, body: planBody() }))).body;
    const r = await run(ev("PUT /patients/{id}/plans/{planId}", { id: patientId, planId: v1.planId, body: { ...planBody([item(ownExercise)]), basedOnVersion: 1 } }));
    expect(r.status).toBe(201);
    expect(r.body.version).toBe(2);
    const history = await run(ev("GET /patients/{id}/plans/{planId}/versions", { id: patientId, planId: v1.planId }));
    expect(history.body.items.map((p: Plan) => p.version)).toEqual([1, 2]);
    expect(history.body.items[0].items).toHaveLength(2);
    const current = await run(ev("GET /patients/{id}/plans/current", { id: patientId }));
    expect(current.body.version).toBe(2);
  });

  it("409 si otra persona guardó antes (versión base desactualizada)", async () => {
    const v1 = (await run(ev("POST /patients/{id}/plans", { id: patientId, body: planBody() }))).body;
    const put = () => run(ev("PUT /patients/{id}/plans/{planId}", { id: patientId, planId: v1.planId, body: { ...planBody(), basedOnVersion: 1 } }));
    expect((await put()).status).toBe(201);
    const second = await put();
    expect(second.status).toBe(409);
    expect(second.body.detail.currentVersion).toBe(2);
  });

  it("otro tenant no ve ni edita la pauta (404)", async () => {
    const v1 = (await run(ev("POST /patients/{id}/plans", { id: patientId, body: planBody() }))).body;
    expect((await run(ev("GET /patients/{id}/plans/current", { tenant: B, id: patientId }))).status).toBe(404);
    expect((await run(ev("GET /patients/{id}/plans/{planId}/versions", { tenant: B, id: patientId, planId: v1.planId }))).status).toBe(404);
    expect((await run(ev("PUT /patients/{id}/plans/{planId}", { tenant: B, id: patientId, planId: v1.planId, body: { ...planBody(), basedOnVersion: 1 } }))).status).toBe(404);
  });

  it("el paciente lee su pauta vigente, no la de otro, y no puede escribir", async () => {
    await run(ev("POST /patients/{id}/plans", { id: patientId, body: planBody() }));
    expect((await run(ev("GET /patients/{id}/plans/current", { role: "paciente", profileId: patientId, id: patientId }))).status).toBe(200);
    expect((await run(ev("GET /patients/{id}/plans/current", { role: "paciente", id: patientId }))).status).toBe(404);
    expect((await run(ev("POST /patients/{id}/plans", { role: "paciente", profileId: patientId, id: patientId, body: planBody() }))).status).toBe(403);
    expect((await run(ev("GET /plan-templates", { role: "paciente", profileId: patientId }))).status).toBe(403);
  });

  it("404 si el paciente no existe en el tenant", async () => {
    const h2 = makePlansHandler({ plans: store, exercises, patients: { exists: async () => false } });
    const r = (await h2(ev("POST /patients/{id}/plans", { id: patientId, body: planBody() }))) as { statusCode: number };
    expect(r.statusCode).toBe(404);
  });

  it("plantillas: crear y listar solo las del tenant", async () => {
    const r = await run(ev("POST /plan-templates", { body: { name: "Hombro fase 1", items: [item(ownExercise)] } }));
    expect(r.status).toBe(201);
    expect(r.body.templateId).toMatch(/^tpl_/);
    expect((await run(ev("GET /plan-templates"))).body.items).toHaveLength(1);
    expect((await run(ev("GET /plan-templates", { tenant: B }))).body.items).toHaveLength(0);
  });

  it("identificadores mal formados → 400", async () => {
    expect((await run(ev("GET /patients/{id}/plans/current", { id: "pat_1#X" }))).status).toBe(400);
  });

  it("patientDirectory: existe si está en el tenant y no de alta clínica", async () => {
    const base = { tenantId: A, patientId, name: "Paciente Ficticia", fictitious: true, createdAt: "2026-12-17T10:00:00Z" };
    const dir = (status?: "invitado" | "activo" | "alta") =>
      patientDirectory({ get: async () => (status ? ({ ...base, status } as never) : undefined) });
    expect(await dir("activo").exists(A, patientId)).toBe(true);
    expect(await dir("invitado").exists(A, patientId)).toBe(true);
    expect(await dir("alta").exists(A, patientId)).toBe(false);
    expect(await dir().exists(A, patientId)).toBe(false);
  });
});
