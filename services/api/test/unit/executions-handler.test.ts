import { beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { CATALOG_TENANT_ID, newId, type Execution, type Exercise, type Patient, type Plan } from "@tartean/domain";
import { makeExecutionsHandler } from "../../src/handlers/executions.js";
import type { ExecutionsStore } from "../../src/data/executions-repository.js";

const A = newId("ten");
const B = newId("ten");
const patientId = newId("pat");
const otherPatient = newId("pat");
const ex1 = newId("exe"); // lunes, miércoles, viernes
const ex2 = newId("exe"); // martes y jueves, del catálogo, con feedback propio

const exercise = (tenantId: string, exerciseId: string, over: Partial<Exercise> = {}): Exercise => ({
  tenantId,
  exerciseId,
  title: "Puente de glúteo",
  bodyZone: "Cadera",
  difficulty: "baja",
  steps: ["Túmbate boca arriba."],
  commonMistakes: [],
  materials: ["esterilla"],
  media: [],
  feedbackFields: [],
  archived: false,
  createdBy: newId("pro"),
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  ...over,
});

const plan = (over: Partial<Plan> = {}): Plan => ({
  tenantId: A,
  patientId,
  planId: newId("pla"),
  version: 3,
  startsOn: "2027-01-01",
  items: [
    { exerciseId: ex1, sets: 3, reps: 12, weekdays: [1, 3, 5] },
    { exerciseId: ex2, sets: 2, holdSeconds: 30, weekdays: [2, 4], side: "ambos" },
  ],
  createdBy: newId("pro"),
  createdAt: "2027-01-01T10:00:00.000Z",
  ...over,
});

class MemoryExecutions implements ExecutionsStore {
  items: Execution[] = [];
  async record(e: Execution) {
    const dup = this.items.find((x) => x.tenantId === e.tenantId && x.patientId === e.patientId && x.clientRequestId === e.clientRequestId);
    if (dup) return { status: "duplicate" as const, execution: dup };
    this.items.push(e);
    return { status: "created" as const, execution: e };
  }
  async listBetween(t: string, p: string, from: string, to: string) {
    return this.items.filter((x) => x.tenantId === t && x.patientId === p && x.recordedAt >= from && x.recordedAt < to);
  }
}

function setup(opts: { now: string; plan?: Plan | null; status?: Patient["status"] }) {
  const store = new MemoryExecutions();
  const currentPlan = opts.plan === null ? undefined : (opts.plan ?? plan());
  const exercises = new Map<string, Exercise>([
    [`${A}/${ex1}`, exercise(A, ex1)],
    [`${CATALOG_TENANT_ID}/${ex2}`, exercise(CATALOG_TENANT_ID, ex2, {
      title: "Plancha lateral",
      feedbackFields: [{ kind: "boolean", key: "molestia", label: "¿Has notado molestias?" }],
    })],
  ]);
  const h = makeExecutionsHandler({
    now: () => new Date(opts.now),
    executions: store,
    exercises: { get: async (t, id) => exercises.get(`${t}/${id}`) },
    plans: {
      getCurrentPointer: async (t, p) => (t === A && p === patientId && currentPlan ? { planId: currentPlan.planId, version: currentPlan.version } : undefined),
      getVersion: async (t, p) => (t === A && p === patientId ? currentPlan : undefined),
    },
    patients: {
      get: async (t, p) =>
        t === A && (p === patientId || p === otherPatient)
          ? { tenantId: A, patientId: p, name: "Paciente Ficticio", fictitious: true, status: opts.status ?? "activo", createdAt: "2026-12-01T10:00:00.000Z" }
          : undefined,
    },
  });
  return { h, store };
}

function ev(routeKey: string, o: { role?: string; profileId?: string; tenant?: string; body?: unknown; id?: string; query?: Record<string, string> } = {}) {
  const role = o.role ?? "paciente";
  return {
    routeKey,
    pathParameters: o.id ? { id: o.id } : undefined,
    queryStringParameters: o.query,
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
    requestContext: { authorizer: { jwt: { claims: { sub: "cognito-sub-ficticio", "custom:tenantId": o.tenant ?? A, "custom:role": role, "custom:profileId": o.profileId ?? (role === "paciente" ? patientId : newId("pro")) } } } },
  } as never;
}

const run = async (h: ReturnType<typeof makeExecutionsHandler>, e: never) => {
  const r = (await h(e)) as { statusCode: number; body: string };
  return { status: r.statusCode, body: JSON.parse(r.body) };
};

const MONDAY_EVENING = "2027-01-04T18:00:00Z";

describe("GET /me/today", () => {
  it("devuelve los ejercicios del día de la semana con dosis, material y feedback", async () => {
    const { h } = setup({ now: MONDAY_EVENING });
    const r = await run(h, ev("GET /me/today"));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ date: "2027-01-04", status: "activa" });
    expect(r.body.items).toHaveLength(1);
    expect(r.body.items[0]).toMatchObject({ exerciseId: ex1, materials: ["esterilla"], dose: { sets: 3, reps: 12 }, status: "pendiente" });
    expect(r.body.items[0].feedbackFields.map((f: { key: string }) => f.key)).toEqual(["dolor", "dificultad"]);
  });

  it("a las 23:30 UTC del lunes ya es martes en Madrid: toca el ejercicio del catálogo", async () => {
    const { h } = setup({ now: "2027-01-04T23:30:00Z" });
    const r = await run(h, ev("GET /me/today"));
    expect(r.body.date).toBe("2027-01-05");
    expect(r.body.items.map((i: { exerciseId: string }) => i.exerciseId)).toEqual([ex2]);
    expect(r.body.items[0].feedbackFields[0].key).toBe("molestia");
  });

  it("en horario de verano también cambia de día a la medianoche local", async () => {
    const p = plan({ startsOn: "2027-06-01" });
    const { h } = setup({ now: "2027-07-05T22:30:00Z", plan: p }); // martes 6 a las 00:30 en Madrid
    const r = await run(h, ev("GET /me/today"));
    expect(r.body.date).toBe("2027-07-06");
    expect(r.body.items.map((i: { exerciseId: string }) => i.exerciseId)).toEqual([ex2]);
  });

  it("marca como hecho lo registrado hoy, pero no lo de ayer", async () => {
    const { h } = setup({ now: MONDAY_EVENING });
    await run(h, ev("POST /me/executions", { body: { clientRequestId: randomUUID(), exerciseId: ex1, completed: true, answers: { dolor: 2, dificultad: 4 }, performedAt: "2027-01-01T10:00:00Z" } }));
    expect((await run(h, ev("GET /me/today"))).body.items[0].status).toBe("pendiente");
    await run(h, ev("POST /me/executions", { body: { clientRequestId: randomUUID(), exerciseId: ex1, completed: true, answers: { dolor: 2, dificultad: 4 } } }));
    expect((await run(h, ev("GET /me/today"))).body.items[0].status).toBe("hecho");
  });

  it("estados sin pauta, pauta futura, pauta terminada y alta clínica", async () => {
    expect((await run(setup({ now: MONDAY_EVENING, plan: null }).h, ev("GET /me/today"))).body.status).toBe("sin_pauta");
    expect((await run(setup({ now: MONDAY_EVENING, plan: plan({ startsOn: "2027-02-01" }) }).h, ev("GET /me/today"))).body.status).toBe("pauta_futura");
    expect((await run(setup({ now: MONDAY_EVENING, plan: plan({ endsOn: "2027-01-03" }) }).h, ev("GET /me/today"))).body.status).toBe("pauta_terminada");
    expect((await run(setup({ now: MONDAY_EVENING, status: "alta" }).h, ev("GET /me/today"))).body.status).toBe("sin_tratamiento");
  });

  it("solo para pacientes", async () => {
    expect((await run(setup({ now: MONDAY_EVENING }).h, ev("GET /me/today", { role: "profesional" }))).status).toBe(403);
  });
});

describe("POST /me/executions", () => {
  const body = (over: Record<string, unknown> = {}) => ({ clientRequestId: randomUUID(), exerciseId: ex1, completed: true, setsDone: 3, answers: { dolor: 3, dificultad: 5 }, ...over });

  it("registra con plan, versión y día local", async () => {
    const { h, store } = setup({ now: MONDAY_EVENING });
    const r = await run(h, ev("POST /me/executions", { body: body() }));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ tenantId: A, patientId, planVersion: 3, localDate: "2027-01-04", completed: true });
    expect(store.items).toHaveLength(1);
  });

  it("reenviar la misma petición no crea un segundo registro", async () => {
    const { h, store } = setup({ now: MONDAY_EVENING });
    const b = body();
    const first = await run(h, ev("POST /me/executions", { body: b }));
    const second = await run(h, ev("POST /me/executions", { body: b }));
    expect(second.status).toBe(200);
    expect(second.body.feedbackId).toBe(first.body.feedbackId);
    expect(store.items).toHaveLength(1);
  });

  it("feedback inválido → 400 con detalle por campo", async () => {
    const { h } = setup({ now: MONDAY_EVENING });
    const r = await run(h, ev("POST /me/executions", { body: body({ answers: { dolor: 12 } }) }));
    expect(r.status).toBe(400);
    expect(r.body.detail.map((i: { path: string[] }) => i.path.join("."))).toEqual(["answers.dolor", "answers.dificultad"]);
  });

  it("si no lo completó, puede registrar el intento sin responder", async () => {
    const { h } = setup({ now: MONDAY_EVENING });
    expect((await run(h, ev("POST /me/executions", { body: body({ completed: false, answers: {} }) }))).status).toBe(201);
  });

  it("ejercicio fuera de su pauta → 404; tratamiento de alta → 409", async () => {
    expect((await run(setup({ now: MONDAY_EVENING }).h, ev("POST /me/executions", { body: body({ exerciseId: newId("exe") }) }))).status).toBe(404);
    expect((await run(setup({ now: MONDAY_EVENING, status: "alta" }).h, ev("POST /me/executions", { body: body() }))).status).toBe(409);
  });

  it("fechas en el futuro o de hace más de 7 días → 400", async () => {
    const { h } = setup({ now: MONDAY_EVENING });
    expect((await run(h, ev("POST /me/executions", { body: body({ performedAt: "2027-01-05T18:00:00Z" }) }))).status).toBe(400);
    expect((await run(h, ev("POST /me/executions", { body: body({ performedAt: "2026-12-20T18:00:00Z" }) }))).status).toBe(400);
  });

  it("el paciente no puede indicar tenant ni paciente en el cuerpo", async () => {
    const { h } = setup({ now: MONDAY_EVENING });
    expect((await run(h, ev("POST /me/executions", { body: body({ patientId: otherPatient }) }))).status).toBe(400);
  });
});

describe("GET /patients/{id}/feedback", () => {
  it("el profesional ve el feedback del rango; otro tenant no; otro paciente no se mezcla", async () => {
    const { h } = setup({ now: MONDAY_EVENING });
    await run(h, ev("POST /me/executions", { body: { clientRequestId: randomUUID(), exerciseId: ex1, completed: true, answers: { dolor: 1, dificultad: 1 } } }));
    const pro = { role: "profesional", id: patientId, query: { from: "2027-01-04", to: "2027-01-04" } };
    expect((await run(h, ev("GET /patients/{id}/feedback", pro))).body.items).toHaveLength(1);
    expect((await run(h, ev("GET /patients/{id}/feedback", { ...pro, id: otherPatient }))).body.items).toHaveLength(0);
    expect((await run(h, ev("GET /patients/{id}/feedback", { ...pro, tenant: B }))).status).toBe(404);
    expect((await run(h, ev("GET /patients/{id}/feedback", { ...pro, query: { from: "2027-01-05", to: "2027-01-05" } }))).body.items).toHaveLength(0);
  });

  it("rangos inválidos o demasiado largos → 400; pacientes → 403", async () => {
    const { h } = setup({ now: MONDAY_EVENING });
    const q = (from: string, to: string) => ev("GET /patients/{id}/feedback", { role: "profesional", id: patientId, query: { from, to } });
    expect((await run(h, q("2027-01-05", "2027-01-04"))).status).toBe(400);
    expect((await run(h, q("2026-01-01", "2027-01-04"))).status).toBe(400);
    expect((await run(h, ev("GET /patients/{id}/feedback", { id: patientId, query: { from: "2027-01-04", to: "2027-01-04" } }))).status).toBe(403);
  });
});
