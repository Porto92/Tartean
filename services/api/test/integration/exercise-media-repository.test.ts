import { beforeAll, describe, expect, it } from "vitest";
import { newId, type Exercise } from "@tartean/domain";
import { createDocumentClient } from "../../src/data/client.js";
import { ExercisesRepository } from "../../src/data/exercises-repository.js";
import { ensureTable } from "./table.js";

/** Contra AWS Emulator. Sin AWS_ENDPOINT_URL se salta. */
const endpoint = process.env.AWS_ENDPOINT_URL;
const table = process.env.TARTEAN_TABLE ?? "tartean-local";
const now = "2026-01-01T00:00:00.000Z";

const mk = (tenantId: string): Exercise => ({
  tenantId, exerciseId: newId("exe"), title: "Ejercicio ficticio", bodyZone: "Cadera", difficulty: "baja",
  steps: ["Paso uno."], commonMistakes: [], materials: ["ninguno"], media: [], feedbackFields: [],
  archived: false, createdBy: newId("pro"), createdAt: now, updatedAt: now,
});
const video = (n: number) => ({ kind: "video" as const, key: `tenants/x/exercises/y/${n}.mp4`, durationSeconds: 10 });

describe.skipIf(!endpoint)("ExercisesRepository.addMedia (emulador)", () => {
  const repo = new ExercisesRepository(createDocumentClient(), table);
  const A = "ten_" + newId("exe").slice(4);
  const B = "ten_" + newId("exe").slice(4);
  beforeAll(() => ensureTable(table));

  it("añade medios en orden sin reemplazar los anteriores", async () => {
    const e = mk(A); await repo.create(e);
    await repo.addMedia(A, e.exerciseId, video(1), now);
    const r = await repo.addMedia(A, e.exerciseId, video(2), "2026-01-02T00:00:00.000Z");
    expect(r.status).toBe("ok");
    const got = await repo.get(A, e.exerciseId);
    expect(got!.media.map((m) => (m.kind === "video" ? m.key : ""))).toEqual([video(1).key, video(2).key]);
    expect(got!.updatedAt).toBe("2026-01-02T00:00:00.000Z");
  });

  it("not_found si no existe y no lo crea; otro tenant no ve ni modifica", async () => {
    const e = mk(A); await repo.create(e);
    expect((await repo.addMedia(B, e.exerciseId, video(1), now)).status).toBe("not_found");
    expect(await repo.get(B, e.exerciseId)).toBeUndefined();
    expect((await repo.get(A, e.exerciseId))!.media).toHaveLength(0);
  });

  it("full al llegar a 10 medios", async () => {
    const e = mk(A); await repo.create(e);
    for (let i = 0; i < 10; i++) expect((await repo.addMedia(A, e.exerciseId, video(i), now)).status).toBe("ok");
    expect((await repo.addMedia(A, e.exerciseId, video(11), now)).status).toBe("full");
    expect((await repo.get(A, e.exerciseId))!.media).toHaveLength(10);
  });
});
