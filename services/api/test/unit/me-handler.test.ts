import { describe, expect, it } from "vitest";
import { newId, type Patient } from "@tartean/domain";
import { makeMeHandler } from "../../src/handlers/me.js";

const A = newId("ten");

function ev(role: string, profileId: string) {
  return {
    requestContext: { authorizer: { jwt: { claims: { sub: "cognito-sub-ficticio", "custom:tenantId": A, "custom:role": role, "custom:profileId": profileId } } } },
  } as never;
}

function setup(patient?: Patient) {
  const activated: string[] = [];
  const h = makeMeHandler({
    tenants: {
      getTenant: async () => ({ tenantId: A, name: "Consulta Ficticia", plan: "basico", createdAt: "2026-12-17T10:00:00.000Z" }),
      getProfessional: async (_t, id) => ({ tenantId: A, professionalId: id, name: "Ane Ficticia", email: "ane@example.com", specialty: "fisioterapia", role: "profesional", createdAt: "2026-12-17T10:00:00.000Z" }),
    },
    patients: {
      get: async (_t, id) => (patient && patient.patientId === id ? patient : undefined),
      activate: async (_t, id) => {
        if (patient?.patientId !== id || patient.status !== "invitado") return false;
        activated.push(id);
        return true;
      },
    },
  });
  return { h, activated };
}

const run = async (h: ReturnType<typeof makeMeHandler>, e: never) => {
  const r = (await h(e)) as { statusCode: number; body: string };
  return { status: r.statusCode, body: JSON.parse(r.body) };
};

const patient = (status: Patient["status"]): Patient => ({
  tenantId: A,
  patientId: newId("pat"),
  name: "Paciente Ficticio",
  fictitious: true,
  status,
  createdAt: "2026-12-17T10:00:00.000Z",
});

describe("GET /me", () => {
  it("devuelve profesional y consulta", async () => {
    const { h } = setup();
    const r = await run(h, ev("profesional", newId("pro")));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ role: "profesional", tenant: { name: "Consulta Ficticia" }, professional: { name: "Ane Ficticia" } });
  });

  it("repara la activación de un paciente que inicia sesión y sigue como invitado", async () => {
    const p = patient("invitado");
    const { h, activated } = setup(p);
    const r = await run(h, ev("paciente", p.patientId));
    expect(r.body.patient).toEqual({ name: "Paciente Ficticio", status: "activo" });
    expect(activated).toEqual([p.patientId]);
  });

  it("no toca a pacientes activos ni de alta", async () => {
    for (const status of ["activo", "alta"] as const) {
      const p = patient(status);
      const { h, activated } = setup(p);
      const r = await run(h, ev("paciente", p.patientId));
      expect(r.body.patient.status).toBe(status);
      expect(activated).toEqual([]);
    }
  });
});
