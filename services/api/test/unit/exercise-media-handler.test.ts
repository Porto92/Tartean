import { describe, expect, it } from "vitest";
import { CATALOG_TENANT_ID, newId, type Exercise, type ExerciseMedia } from "@tartean/domain";
import { makeHandler, type MediaExercisesStore } from "../../src/handlers/exercise-media.js";
import type { MediaStorage, ObjectInfo, PatientExerciseAccess } from "../../src/media/media-storage.js";
import { exerciseVideoKey, pendingUploadKey } from "../../src/media/media-keys.js";

const A = "ten_" + "a".repeat(32);
const B = "ten_" + "b".repeat(32);
const now = "2026-01-01T00:00:00.000Z";

const mk = (tenantId: string, over: Partial<Exercise> = {}): Exercise => ({
  tenantId, exerciseId: newId("exe"), title: "Puente de glúteo", bodyZone: "Cadera", difficulty: "baja",
  steps: ["Túmbate boca arriba."], commonMistakes: [], materials: ["esterilla"], media: [], feedbackFields: [],
  archived: false, createdBy: newId("pro"), createdAt: now, updatedAt: now, ...over,
});

function setup(access?: PatientExerciseAccess) {
  const items = new Map<string, Exercise>();
  const objects = new Map<string, ObjectInfo>();
  const signed: { op: string; key: string; contentType?: string; sizeBytes?: number }[] = [];
  const promoted: { from: string; to: string }[] = [];
  const store: MediaExercisesStore = {
    async get(t, id) { return items.get(`${t}/${id}`); },
    async addMedia(t, id, media: ExerciseMedia, at) {
      const e = items.get(`${t}/${id}`);
      if (!e) return { status: "not_found" };
      if (e.media.length >= 10) return { status: "full" };
      const u = { ...e, media: [...e.media, media], updatedAt: at };
      items.set(`${t}/${id}`, u);
      return { status: "ok", exercise: u };
    },
  };
  const storage: MediaStorage = {
    async presignUpload(key, contentType, sizeBytes) { signed.push({ op: "put", key, contentType, sizeBytes }); return { url: `https://s3.test/${key}?sig=put`, expiresInSeconds: 600 }; },
    async presignRead(key) { signed.push({ op: "get", key }); return { url: `https://s3.test/${key}?sig=get`, expiresInSeconds: 3600 }; },
    async head(key) { return objects.get(key); },
    async promote(from, to) { const o = objects.get(from); if (!o) throw new Error("no existe"); objects.set(to, o); promoted.push({ from, to }); },
  };
  const put = (e: Exercise) => { items.set(`${e.tenantId}/${e.exerciseId}`, e); return e; };
  return { h: makeHandler(store, storage, access), put, items, objects, signed, promoted };
}

function ev(routeKey: string, opts: { tenant?: string; role?: string; id?: string; index?: string; body?: unknown } = {}) {
  const role = opts.role ?? "profesional";
  return {
    routeKey,
    pathParameters: { id: opts.id, index: opts.index },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    requestContext: { http: {}, authorizer: { jwt: { claims: { "custom:tenantId": opts.tenant ?? A, sub: "cognito-sub-ficticio", "custom:role": role, "custom:profileId": role === "paciente" ? newId("pat") : newId("pro") } } } },
  } as never;
}
const run = async (h: ReturnType<typeof makeHandler>, e: never) => {
  const r = (await h(e)) as { statusCode: number; body: string };
  return { status: r.statusCode, body: JSON.parse(r.body) };
};
const UP = "POST /exercises/{id}/media/upload-url";
const CONFIRM = "POST /exercises/{id}/media/confirm";
const READ = "GET /exercises/{id}/media/{index}/url";

describe("subida de vídeos", () => {
  it("firma una URL PUT con la clave del tenant y tipo y tamaño fijados", async () => {
    const s = setup(); const e = s.put(mk(A));
    const r = await run(s.h, ev(UP, { id: e.exerciseId, body: { contentType: "video/mp4", sizeBytes: 5_000_000 } }));
    expect(r.status).toBe(200);
    // La subida va a la zona pendiente; solo pasa a tenants/ al confirmar.
    expect(r.body.key).toMatch(new RegExp(`^uploads-pending/tenants/${A}/exercises/${e.exerciseId}/[0-9a-f-]{36}\\.mp4$`));
    expect(r.body.expiresInSeconds).toBe(600);
    expect(s.signed[0]).toMatchObject({ op: "put", contentType: "video/mp4", sizeBytes: 5_000_000 });
  });

  it.each([
    [{ contentType: "video/avi", sizeBytes: 10 }],
    [{ contentType: "image/png", sizeBytes: 10 }],
    [{ contentType: "video/mp4", sizeBytes: 200 * 1024 * 1024 + 1 }],
    [{ contentType: "video/mp4", sizeBytes: 0 }],
    [{ contentType: "video/mp4" }],
    [{ contentType: "video/mp4", sizeBytes: 10, key: "tenants/x" }],
  ])("400 con tipo o tamaño no permitido %j", async (body) => {
    const s = setup(); const e = s.put(mk(A));
    expect((await run(s.h, ev(UP, { id: e.exerciseId, body }))).status).toBe(400);
    expect(s.signed).toHaveLength(0);
  });

  it("admite 200 MB exactos y quicktime", async () => {
    const s = setup(); const e = s.put(mk(A));
    const r = await run(s.h, ev(UP, { id: e.exerciseId, role: "admin_clinica", body: { contentType: "video/quicktime", sizeBytes: 200 * 1024 * 1024 } }));
    expect(r.status).toBe(200);
    expect(r.body.key).toMatch(/\.mov$/);
  });

  it("404 si el ejercicio es de otro tenant o no existe", async () => {
    const s = setup(); const e = s.put(mk(B));
    const body = { contentType: "video/mp4", sizeBytes: 10 };
    expect((await run(s.h, ev(UP, { id: e.exerciseId, body }))).status).toBe(404);
    expect((await run(s.h, ev(UP, { id: newId("exe"), body }))).status).toBe(404);
    expect(s.signed).toHaveLength(0);
  });

  it("403 al subir a un ejercicio del catálogo y 403 a pacientes", async () => {
    const s = setup(); const cat = s.put(mk(CATALOG_TENANT_ID)); const own = s.put(mk(A));
    const body = { contentType: "video/mp4", sizeBytes: 10 };
    expect((await run(s.h, ev(UP, { id: cat.exerciseId, body }))).status).toBe(403);
    expect((await run(s.h, ev(UP, { id: own.exerciseId, role: "paciente", body }))).status).toBe(403);
    expect(s.signed).toHaveLength(0);
  });

  it("401 sin token", async () => {
    const s = setup();
    expect((await run(s.h, { routeKey: UP, requestContext: { http: {} } } as never)).status).toBe(401);
  });

  it("409 si el ejercicio ya tiene 10 medios", async () => {
    const s = setup();
    const e = s.put(mk(A, { media: Array.from({ length: 10 }, (_, i) => ({ kind: "animation2d" as const, key: `k${i}` })) }));
    expect((await run(s.h, ev(UP, { id: e.exerciseId, body: { contentType: "video/mp4", sizeBytes: 10 } }))).status).toBe(409);
  });
});

describe("confirmación de subida", () => {
  const setupUploaded = (size = 1000, contentType = "video/mp4") => {
    const s = setup(); const e = s.put(mk(A));
    const finalKey = exerciseVideoKey(A, e.exerciseId, "video/mp4");
    const key = pendingUploadKey(finalKey);
    s.objects.set(key, { contentType, sizeBytes: size });
    return { s, e, key, finalKey };
  };

  it("añade el medio al ejercicio", async () => {
    const { s, e, key, finalKey } = setupUploaded();
    const r = await run(s.h, ev(CONFIRM, { id: e.exerciseId, body: { key, durationSeconds: 42 } }));
    expect(r.status).toBe(200);
    expect(r.body.media).toEqual([{ kind: "video", key: finalKey, durationSeconds: 42 }]);
    expect(s.promoted).toEqual([{ from: key, to: finalKey }]);
    expect(s.items.get(`${A}/${e.exerciseId}`)!.media).toHaveLength(1);
  });

  it("es idempotente: confirmar dos veces no duplica", async () => {
    const { s, e, key } = setupUploaded();
    await run(s.h, ev(CONFIRM, { id: e.exerciseId, body: { key, durationSeconds: 42 } }));
    const r = await run(s.h, ev(CONFIRM, { id: e.exerciseId, body: { key, durationSeconds: 42 } }));
    expect(r.status).toBe(200);
    expect(r.body.media).toHaveLength(1);
  });

  it("400 con una clave de otro tenant (sin llegar a consultar S3)", async () => {
    const { s, e } = setupUploaded();
    const foreign = pendingUploadKey(exerciseVideoKey(B, e.exerciseId, "video/mp4"));
    s.objects.set(foreign, { contentType: "video/mp4", sizeBytes: 10 });
    expect((await run(s.h, ev(CONFIRM, { id: e.exerciseId, body: { key: foreign, durationSeconds: 5 } }))).status).toBe(400);
    expect(s.items.get(`${A}/${e.exerciseId}`)!.media).toHaveLength(0);
  });

  it("400 con una clave de otro ejercicio o mal formada", async () => {
    const { s, e } = setupUploaded();
    for (const key of [
      pendingUploadKey(exerciseVideoKey(A, newId("exe"), "video/mp4")),
      // Una clave definitiva (sin pasar por la zona pendiente) tampoco vale.
      exerciseVideoKey(A, e.exerciseId, "video/mp4"),
      `uploads-pending/tenants/${A}/exercises/${e.exerciseId}/../x.mp4`,
      "cualquier-cosa",
    ]) {
      expect((await run(s.h, ev(CONFIRM, { id: e.exerciseId, body: { key, durationSeconds: 5 } }))).status).toBe(400);
    }
  });

  it("404 si el objeto no existe en S3", async () => {
    const { s, e } = setupUploaded();
    const key = pendingUploadKey(exerciseVideoKey(A, e.exerciseId, "video/mp4"));
    expect((await run(s.h, ev(CONFIRM, { id: e.exerciseId, body: { key, durationSeconds: 5 } }))).status).toBe(404);
  });

  it("400 si el tipo o el tamaño subido no cuadran", async () => {
    const a = setupUploaded(1000, "application/octet-stream");
    expect((await run(a.s.h, ev(CONFIRM, { id: a.e.exerciseId, body: { key: a.key, durationSeconds: 5 } }))).status).toBe(400);
    const b = setupUploaded(200 * 1024 * 1024 + 1);
    expect((await run(b.s.h, ev(CONFIRM, { id: b.e.exerciseId, body: { key: b.key, durationSeconds: 5 } }))).status).toBe(400);
  });

  it("400 con duración fuera de 1..3600", async () => {
    const { s, e, key } = setupUploaded();
    for (const durationSeconds of [0, 3601, 1.5, "10"]) {
      expect((await run(s.h, ev(CONFIRM, { id: e.exerciseId, body: { key, durationSeconds } }))).status).toBe(400);
    }
  });

  it("otro tenant, catálogo y paciente", async () => {
    const { s, e, key } = setupUploaded();
    const body = { key, durationSeconds: 5 };
    expect((await run(s.h, ev(CONFIRM, { id: e.exerciseId, tenant: B, body }))).status).toBe(404);
    expect((await run(s.h, ev(CONFIRM, { id: s.put(mk(CATALOG_TENANT_ID)).exerciseId, body }))).status).toBe(403);
    expect((await run(s.h, ev(CONFIRM, { id: e.exerciseId, role: "paciente", body }))).status).toBe(403);
  });
});

describe("URL firmada de lectura", () => {
  const withVideo = (tenant: string) => {
    const s = setup(); const id = newId("exe");
    const key = exerciseVideoKey(tenant, id, "video/mp4");
    const e = s.put(mk(tenant, { exerciseId: id, media: [{ kind: "video", key, durationSeconds: 30 }] }));
    return { s, e, key };
  };

  it("el profesional obtiene URL de 1 hora de un vídeo propio", async () => {
    const { s, e, key } = withVideo(A);
    const r = await run(s.h, ev(READ, { id: e.exerciseId, index: "0" }));
    expect(r.status).toBe(200);
    expect(r.body.expiresInSeconds).toBe(3600);
    expect(s.signed[0]).toEqual({ op: "get", key });
  });

  it("también de un ejercicio del catálogo", async () => {
    const { s, e } = withVideo(CATALOG_TENANT_ID);
    expect((await run(s.h, ev(READ, { id: e.exerciseId, index: "0" }))).status).toBe(200);
  });

  it("otro tenant obtiene 404 y no se firma nada", async () => {
    const { s, e } = withVideo(A);
    expect((await run(s.h, ev(READ, { id: e.exerciseId, index: "0", tenant: B }))).status).toBe(404);
    expect(s.signed).toHaveLength(0);
  });

  it("404 con índice fuera de rango o no numérico; 400 con negativo", async () => {
    const { s, e } = withVideo(A);
    expect((await run(s.h, ev(READ, { id: e.exerciseId, index: "3" }))).status).toBe(404);
    expect((await run(s.h, ev(READ, { id: e.exerciseId, index: "-1" }))).status).toBe(400);
    expect((await run(s.h, ev(READ, { id: e.exerciseId, index: "x" }))).status).toBe(400);
  });

  it("no firma una clave guardada que no pertenece al tenant del ejercicio", async () => {
    const s = setup();
    const e = s.put(mk(A, { media: [{ kind: "video", key: exerciseVideoKey(B, newId("exe"), "video/mp4"), durationSeconds: 5 }] }));
    expect((await run(s.h, ev(READ, { id: e.exerciseId, index: "0" }))).status).toBe(404);
    expect(s.signed).toHaveLength(0);
  });

  it("paciente: sin acceso por defecto (provisional hasta #6) y con acceso si el fake lo permite", async () => {
    const { s, e } = withVideo(A);
    const r = await run(s.h, ev(READ, { id: e.exerciseId, index: "0", role: "paciente" }));
    expect(r.status).toBe(404);
    expect(s.signed).toHaveLength(0);

    const calls: string[] = [];
    const yes = setup({ async canPatientSeeExercise(t, p, x) { calls.push(`${t}|${p.slice(0, 4)}|${x}`); return true; } });
    const id = newId("exe");
    yes.put(mk(A, { exerciseId: id, media: [{ kind: "video", key: exerciseVideoKey(A, id, "video/mp4"), durationSeconds: 5 }] }));
    expect((await run(yes.h, ev(READ, { id, index: "0", role: "paciente" }))).status).toBe(200);
    expect(calls).toEqual([`${A}|pat_|${id}`]);
    // Aunque tenga acceso, un paciente de otro tenant no ve el ejercicio.
    expect((await run(yes.h, ev(READ, { id, index: "0", role: "paciente", tenant: B }))).status).toBe(404);
  });
});
