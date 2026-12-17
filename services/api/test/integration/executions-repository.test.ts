import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { newId, type Execution } from "@tartean/domain";
import { createDocumentClient } from "../../src/data/client.js";
import { ExecutionsRepository } from "../../src/data/executions-repository.js";
import { ensureTable } from "./table.js";

const endpoint = process.env.AWS_ENDPOINT_URL;
const table = process.env.TARTEAN_TABLE ?? "tartean-local";

describe.skipIf(!endpoint)("ExecutionsRepository (emulador)", () => {
  const repo = new ExecutionsRepository(createDocumentClient(), table);
  beforeAll(() => ensureTable(table));

  const execution = (tenantId: string, patientId: string, recordedAt: string, clientRequestId = randomUUID()): Execution => ({
    tenantId,
    patientId,
    feedbackId: newId("fbk"),
    planId: newId("pla"),
    planVersion: 1,
    exerciseId: newId("exe"),
    completed: true,
    answers: { dolor: 2 },
    recordedAt,
    localDate: recordedAt.slice(0, 10),
    clientRequestId,
  });

  it("idempotente: el mismo clientRequestId devuelve el original", async () => {
    const [t, p] = [newId("ten"), newId("pat")];
    const first = execution(t, p, "2027-01-04T18:00:00.000Z");
    expect((await repo.record(first)).status).toBe("created");
    const retry = { ...execution(t, p, "2027-01-04T18:05:00.000Z"), clientRequestId: first.clientRequestId };
    const res = await repo.record(retry);
    expect(res).toMatchObject({ status: "duplicate", execution: { feedbackId: first.feedbackId } });
    expect(await repo.listBetween(t, p, "2027-01-04T00:00:00.000Z", "2027-01-05T00:00:00.000Z")).toHaveLength(1);
  });

  it("rango [from, to) y aislamiento entre pacientes y tenants", async () => {
    const [t, p] = [newId("ten"), newId("pat")];
    await repo.record(execution(t, p, "2027-01-04T23:00:00.000Z"));
    await repo.record(execution(t, p, "2027-01-05T10:00:00.000Z"));
    expect(await repo.listBetween(t, p, "2027-01-04T23:00:00.000Z", "2027-01-05T23:00:00.000Z")).toHaveLength(2);
    expect(await repo.listBetween(t, p, "2027-01-05T10:00:00.000Z", "2027-01-05T23:00:00.000Z")).toHaveLength(1);
    expect(await repo.listBetween(t, newId("pat"), "2027-01-01T00:00:00.000Z", "2027-02-01T00:00:00.000Z")).toHaveLength(0);
    expect(await repo.listBetween(newId("ten"), p, "2027-01-01T00:00:00.000Z", "2027-02-01T00:00:00.000Z")).toHaveLength(0);
  });
});
