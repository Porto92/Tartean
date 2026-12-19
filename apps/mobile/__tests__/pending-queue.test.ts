import AsyncStorage from "@react-native-async-storage/async-storage";
import { enqueue, flush, listPending, type PendingExecution } from "../src/today/pending-queue";
import { clearLocalData, ensureOwner, loadTodayCache, saveTodayCache } from "../src/today/local-data";
import { markActiveDay, loadActiveDays } from "../src/today/history";
import { uuidv4 } from "../src/today/uuid";

const rec = (n: number): PendingExecution => ({
  clientRequestId: `00000000-0000-4000-8000-00000000000${n}`,
  exerciseId: "exe_" + "a".repeat(32),
  completed: true,
  answers: { dolor: 2, dificultad: 5 },
  performedAt: "2026-12-19T09:00:00.000Z",
});

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("cola de registros pendientes", () => {
  it("persiste y no duplica el mismo clientRequestId", async () => {
    await enqueue(rec(1));
    await enqueue(rec(1));
    await enqueue(rec(2));
    expect((await listPending()).map((p) => p.clientRequestId)).toEqual([rec(1).clientRequestId, rec(2).clientRequestId]);
  });

  it("sin red conserva todo y reenvía luego con el mismo clientRequestId", async () => {
    await enqueue(rec(1));
    await enqueue(rec(2));
    const offline = jest.fn().mockResolvedValue("retry");
    const r1 = await flush(offline);
    expect(r1).toMatchObject({ sent: [], remaining: 2 });
    expect(offline).toHaveBeenCalledTimes(1); // se detiene en el primer fallo

    const online = jest.fn().mockResolvedValue("sent");
    const r2 = await flush(online);
    expect(r2.sent).toHaveLength(2);
    expect(r2.remaining).toBe(0);
    expect(online.mock.calls.map((c) => c[0].clientRequestId)).toEqual([rec(1).clientRequestId, rec(2).clientRequestId]);
    expect(await listPending()).toEqual([]);
    // Un segundo envío no manda nada: sin duplicados.
    const again = jest.fn();
    await flush(again);
    expect(again).not.toHaveBeenCalled();
  });

  it("si cae a mitad, solo queda lo que no se envió", async () => {
    await enqueue(rec(1));
    await enqueue(rec(2));
    const send = jest.fn().mockResolvedValueOnce("sent").mockResolvedValueOnce("retry");
    const r = await flush(send);
    expect(r.sent).toHaveLength(1);
    expect((await listPending()).map((p) => p.clientRequestId)).toEqual([rec(2).clientRequestId]);
  });

  it("descarta lo que la API rechaza para no bloquear al resto", async () => {
    await enqueue(rec(1));
    await enqueue(rec(2));
    const send = jest.fn().mockResolvedValueOnce("rejected").mockResolvedValueOnce("sent");
    const r = await flush(send);
    expect(r.dropped).toHaveLength(1);
    expect(r.sent).toHaveLength(1);
    expect(await listPending()).toEqual([]);
  });

  it("sesión caducada: para y conserva", async () => {
    await enqueue(rec(1));
    const r = await flush(jest.fn().mockResolvedValue("unauthorized"));
    expect(r.unauthorized).toBe(true);
    expect(await listPending()).toHaveLength(1);
  });
});

describe("datos locales", () => {
  it("cambiar de persona borra pendientes, historial y caché", async () => {
    await ensureOwner("a.ficticia@example.com");
    await enqueue(rec(1));
    await markActiveDay("2026-12-18");
    await saveTodayCache({ date: "2026-12-19", status: "sin_pauta", items: [] });
    await ensureOwner("a.ficticia@example.com");
    expect(await listPending()).toHaveLength(1);
    await ensureOwner("b.ficticia@example.com");
    expect(await listPending()).toEqual([]);
    expect((await loadActiveDays()).size).toBe(0);
    expect(await loadTodayCache("2026-12-19")).toBeNull();
  });

  it("la caché solo vale el mismo día", async () => {
    await saveTodayCache({ date: "2026-12-19", status: "sin_pauta", items: [] });
    expect(await loadTodayCache("2026-12-20")).toBeNull();
    expect(await loadTodayCache("2026-12-19")).not.toBeNull();
    await clearLocalData();
    expect(await loadTodayCache("2026-12-19")).toBeNull();
  });

  it("uuidv4 genera identificadores válidos y distintos", () => {
    const a = uuidv4();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(uuidv4()).not.toBe(a);
  });
});
