import { describe, expect, it } from "vitest";
import { CATALOG_TENANT_ID, newId, type Exercise } from "@tartean/domain";
import { makeHandler, type ExercisesStore } from "../../src/handlers/exercises.js";
import { matchesTitle } from "../../src/data/exercises-repository.js";

/** Repositorio en memoria con la misma semántica que el real (tenant + id). */
function fakeStore() {
  const items = new Map<string, Exercise>();
  const k = (t: string, id: string) => `${t}/${id}`;
  const store: ExercisesStore = {
    async create(e) { items.set(k(e.tenantId, e.exerciseId), e); },
    async get(t, id) { return items.get(k(t, id)); },
    async update(e) {
      if (!items.has(k(e.tenantId, e.exerciseId))) return false;
      items.set(k(e.tenantId, e.exerciseId), e);
      return true;
    },
    async archive(t, id, now) {
      const e = items.get(k(t, id));
      if (!e) return undefined;
      const a = { ...e, archived: true, updatedAt: now };
      items.set(k(t, id), a);
      return a;
    },
    async list(t, o = {}) {
      return {
        items: [...items.values()].filter((e) => e.tenantId === t && (o.includeArchived || !e.archived) && (!o.zone || e.bodyZone.toLowerCase() === o.zone.toLowerCase()) && (!o.q || matchesTitle(e.title, o.q))),
        cursor: undefined,
      };
    },
  };
  return { store, items };
}

const now = "2026-01-01T00:00:00.000Z";
const mk = (tenantId: string, over: Partial<Exercise> = {}): Exercise => ({
  tenantId,
  exerciseId: newId("exe"),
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
  createdAt: now,
  updatedAt: now,
  ...over,
});

const body = { title: "Elevación lateral", bodyZone: "Hombro", difficulty: "media", steps: ["Eleva el brazo."], materials: ["ninguno"] };

function ev(routeKey: string, opts: { tenant?: string; role?: string; id?: string; body?: unknown; query?: Record<string, string> } = {}) {
  const [method, path] = routeKey.split(" ");
  return {
    routeKey,
    rawPath: path,
    queryStringParameters: opts.query,
    pathParameters: opts.id ? { id: opts.id } : undefined,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    requestContext: {
      http: { method, path },
      authorizer: { jwt: { claims: { "custom:tenantId": opts.tenant ?? "ten_" + "a".repeat(32), sub: "cognito-sub-ficticio", "custom:role": opts.role ?? "profesional", "custom:profileId": (opts.role ?? "profesional") === "paciente" ? newId("pat") : newId("pro") } } },
    },
  } as never;
}
const run = async (h: ReturnType<typeof makeHandler>, e: never) => {
  const r = (await h(e)) as { statusCode: number; body: string };
  return { status: r.statusCode, body: JSON.parse(r.body) };
};

describe("handler de ejercicios", () => {
  const A = "ten_" + "a".repeat(32);
  const B = "ten_" + "b".repeat(32);

  it("401 sin token válido y 403 para pacientes", async () => {
    const { store } = fakeStore();
    const h = makeHandler(store);
    const sinToken = { routeKey: "GET /exercises", requestContext: { http: { method: "GET" } } } as never;
    expect((await run(h, sinToken)).status).toBe(401);
    expect((await run(h, ev("GET /exercises", { role: "paciente" }))).status).toBe(403);
  });

  it("crea con el tenant del token e ignora uno enviado en el cuerpo", async () => {
    const { store, items } = fakeStore();
    const h = makeHandler(store);
    const r = await run(h, ev("POST /exercises", { tenant: A, body: { ...body, tenantId: B } }));
    expect(r.status).toBe(201);
    expect(r.body.tenantId).toBe(A);
    expect(r.body.archived).toBe(false);
    // El autor es el perfil de profesional del token, no el sub de Cognito.
    expect(r.body.createdBy).toMatch(/^pro_[0-9a-f]{32}$/);
    expect(items.size).toBe(1);
  });

  it("400 si las claves de feedbackFields se repiten", async () => {
    const { store } = fakeStore();
    const f = { kind: "boolean", key: "dolor", label: "Dolor" };
    const r = await run(makeHandler(store), ev("POST /exercises", { body: { ...body, feedbackFields: [f, f] } }));
    expect(r.status).toBe(400);
  });

  it("GET por id: propio, catálogo y 404 si es de otro tenant", async () => {
    const { store } = fakeStore();
    const own = mk(A);
    const cat = mk(CATALOG_TENANT_ID);
    const other = mk(B);
    for (const e of [own, cat, other]) await store.create(e);
    const h = makeHandler(store);
    expect((await run(h, ev("GET /exercises/{id}", { tenant: A, id: own.exerciseId }))).body.source).toBe("own");
    expect((await run(h, ev("GET /exercises/{id}", { tenant: A, id: cat.exerciseId }))).body.source).toBe("catalog");
    expect((await run(h, ev("GET /exercises/{id}", { tenant: A, id: other.exerciseId }))).status).toBe(404);
    expect((await run(h, ev("GET /exercises/{id}", { tenant: A, id: "no-valido" }))).status).toBe(400);
  });

  it("PUT actualiza y mueve updatedAt; rechaza campos inmutables", async () => {
    const { store } = fakeStore();
    const own = mk(A);
    await store.create(own);
    const h = makeHandler(store);
    const ok = await run(h, ev("PUT /exercises/{id}", { tenant: A, id: own.exerciseId, body }));
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ title: "Elevación lateral", tenantId: A, exerciseId: own.exerciseId, createdBy: own.createdBy, createdAt: now });
    expect(ok.body.updatedAt).not.toBe(now);
    const bad = await run(h, ev("PUT /exercises/{id}", { tenant: A, id: own.exerciseId, body: { ...body, tenantId: B } }));
    expect(bad.status).toBe(400);
  });

  it("PUT no borra ni cambia los vídeos aunque el cuerpo traiga otros", async () => {
    const { store } = fakeStore();
    const video = { kind: "video" as const, key: `tenants/${A}/exercises/x/00000000-0000-0000-0000-000000000000.mp4`, durationSeconds: 30 };
    const own = mk(A, { media: [video] });
    await store.create(own);
    const h = makeHandler(store);
    const r = await run(h, ev("PUT /exercises/{id}", { tenant: A, id: own.exerciseId, body: { ...body, media: [] } }));
    expect(r.status).toBe(200);
    expect(r.body.media).toEqual([video]);
  });

  it("PUT/archive sobre ejercicio de otro tenant dan 404 y sobre el catálogo 403", async () => {
    const { store } = fakeStore();
    const other = mk(B);
    const cat = mk(CATALOG_TENANT_ID);
    await store.create(other);
    await store.create(cat);
    const h = makeHandler(store);
    expect((await run(h, ev("PUT /exercises/{id}", { tenant: A, id: other.exerciseId, body }))).status).toBe(404);
    expect((await run(h, ev("POST /exercises/{id}/archive", { tenant: A, id: other.exerciseId }))).status).toBe(404);
    expect((await run(h, ev("PUT /exercises/{id}", { tenant: A, id: cat.exerciseId, body }))).status).toBe(403);
    expect((await run(h, ev("POST /exercises/{id}/archive", { tenant: A, id: cat.exerciseId }))).status).toBe(403);
  });

  it("archivar saca del listado por defecto pero sigue accesible por id", async () => {
    const { store } = fakeStore();
    const own = mk(A);
    await store.create(own);
    const h = makeHandler(store);
    expect((await run(h, ev("POST /exercises/{id}/archive", { tenant: A, id: own.exerciseId }))).body.archived).toBe(true);
    expect((await run(h, ev("GET /exercises", { tenant: A, query: { source: "own" } }))).body.items).toHaveLength(0);
    expect((await run(h, ev("GET /exercises/{id}", { tenant: A, id: own.exerciseId }))).body.archived).toBe(true);
  });

  it("source: all mezcla propios y catálogo; own y catalog filtran", async () => {
    const { store } = fakeStore();
    await store.create(mk(A));
    await store.create(mk(CATALOG_TENANT_ID));
    await store.create(mk(B));
    const h = makeHandler(store);
    const sources = async (source?: string) => (await run(h, ev("GET /exercises", { tenant: A, query: source ? { source } : {} }))).body.items.map((i: { source: string }) => i.source).sort();
    expect(await sources()).toEqual(["catalog", "own"]);
    expect(await sources("own")).toEqual(["own"]);
    expect(await sources("catalog")).toEqual(["catalog"]);
    expect((await run(h, ev("GET /exercises", { query: { source: "otro" } }))).status).toBe(400);
  });

  it("copiar del catálogo crea un ejercicio propio nuevo", async () => {
    const { store } = fakeStore();
    const cat = mk(CATALOG_TENANT_ID);
    await store.create(cat);
    const h = makeHandler(store);
    const r = await run(h, ev("POST /exercises/{id}/copy", { tenant: A, id: cat.exerciseId }));
    expect(r.status).toBe(201);
    expect(r.body.tenantId).toBe(A);
    expect(r.body.exerciseId).not.toBe(cat.exerciseId);
    expect(r.body.title).toBe(cat.title);
    expect((await run(h, ev("POST /exercises/{id}/copy", { tenant: A, id: r.body.exerciseId }))).status).toBe(404);
  });

  it("un token del tenant del catálogo no puede escribir (403) pero sí leer", async () => {
    const { store } = fakeStore();
    const h = makeHandler(store);
    expect((await run(h, ev("POST /exercises", { tenant: CATALOG_TENANT_ID, body }))).status).toBe(403);
    expect((await run(h, ev("GET /exercises", { tenant: CATALOG_TENANT_ID }))).status).toBe(200);
  });

  it("ruta desconocida: 405", async () => {
    const { store } = fakeStore();
    expect((await run(makeHandler(store), ev("DELETE /exercises/{id}", { id: newId("exe") }))).status).toBe(405);
  });
});

describe("búsqueda por título", () => {
  it("ignora mayúsculas y tildes", () => {
    expect(matchesTitle("Rotación externa con banda", "rotacion")).toBe(true);
    expect(matchesTitle("Puente de glúteo", "GLUTEO")).toBe(true);
    expect(matchesTitle("Puente de glúteo", "hombro")).toBe(false);
  });
});
