import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { z } from "zod";
import { CATALOG_TENANT_ID, newId, Plan, PlanBody, PlanTemplate, PlanTemplateBody, PlanVersionBody, type PlanItem } from "@tartean/domain";
import { createDocumentClient, tableName } from "../data/client.js";
import { ExercisesRepository } from "../data/exercises-repository.js";
import { PlansRepository, PlanVersionConflictError, type PlansStore } from "../data/plans-repository.js";
import { PatientsRepository } from "../data/patients-repository.js";
import { authFromEvent, requireRole, type AuthContext } from "../http/auth.js";
import { handleErrors, parseJsonBody } from "../http/handle.js";
import { json, problem } from "../http/response.js";

const PatientId = z.string().regex(/^pat_[0-9a-f]{32}$/, "Identificador de paciente no válido");
const PlanId = z.string().regex(/^pla_[0-9a-f]{32}$/, "Identificador de pauta no válido");

/** Lo que el handler necesita de la biblioteca: saber si un ejercicio se puede asignar. */
export interface ExerciseLookup {
  get(tenantId: string, exerciseId: string): Promise<{ archived?: boolean } | undefined>;
}

/** Comprueba que el paciente existe en el tenant y no está de alta clínica. */
export interface PatientDirectory {
  exists(tenantId: string, patientId: string): Promise<boolean>;
}

export function patientDirectory(repo: Pick<PatientsRepository, "get">): PatientDirectory {
  return {
    async exists(tenantId, patientId) {
      const p = await repo.get(tenantId, patientId);
      return !!p && p.status !== "alta";
    },
  };
}

export interface PlansDeps {
  plans: PlansStore;
  exercises: ExerciseLookup;
  patients: PatientDirectory;
  now?: () => Date;
}

class NotFound extends Error {}

/** Todos los ejercicios deben existir en la biblioteca propia o en el catálogo común, y no estar archivados. */
async function assertExercisesAssignable(exercises: ExerciseLookup, tenantId: string, items: PlanItem[]) {
  const missing: string[] = [];
  for (const id of new Set(items.map((i) => i.exerciseId))) {
    const found = (await exercises.get(tenantId, id)) ?? (await exercises.get(CATALOG_TENANT_ID, id));
    if (!found || found.archived) missing.push(id);
  }
  if (missing.length) {
    throw new z.ZodError(
      missing.map((id) => ({ code: "custom" as const, path: ["items"], message: `Ejercicio no disponible: ${id}` })),
    );
  }
}

/** Un paciente solo puede leer su propia pauta; profesionales, las de su tenant. */
function canRead(auth: AuthContext, patientId: string) {
  if (auth.role === "paciente" && auth.profileId !== patientId) throw new NotFound();
}

export function makePlansHandler(deps: PlansDeps) {
  const now = deps.now ?? (() => new Date());

  return (event: APIGatewayProxyEventV2WithJWTAuthorizer) =>
    handleErrors(async () => {
      const auth = authFromEvent(event);
      const route = event.routeKey;
      try {
        // --- Plantillas (solo profesionales) ---
        if (route === "GET /plan-templates") {
          requireRole(auth, "profesional", "admin_clinica");
          return json(200, { items: await deps.plans.listTemplates(auth.tenantId) });
        }
        if (route === "POST /plan-templates") {
          requireRole(auth, "profesional", "admin_clinica");
          const body = PlanTemplateBody.parse(parseJsonBody(event.body));
          await assertExercisesAssignable(deps.exercises, auth.tenantId, body.items);
          const template = PlanTemplate.parse({
            ...body,
            tenantId: auth.tenantId,
            templateId: newId("tpl"),
            createdBy: auth.profileId,
            createdAt: now().toISOString(),
          });
          await deps.plans.createTemplate(template);
          return json(201, template);
        }

        // --- Pautas de un paciente ---
        const patientId = PatientId.parse(event.pathParameters?.id);

        if (route === "GET /patients/{id}/plans/current") {
          canRead(auth, patientId);
          const pointer = await deps.plans.getCurrentPointer(auth.tenantId, patientId);
          if (!pointer) return problem(404, "Este paciente todavía no tiene pauta");
          const plan = await deps.plans.getVersion(auth.tenantId, patientId, pointer.planId, pointer.version);
          if (!plan) throw new Error("Puntero de pauta sin versión");
          return json(200, plan);
        }

        if (route === "GET /patients/{id}/plans/{planId}/versions") {
          requireRole(auth, "profesional", "admin_clinica");
          const planId = PlanId.parse(event.pathParameters?.planId);
          const versions = await deps.plans.listVersions(auth.tenantId, patientId, planId);
          if (!versions.length) throw new NotFound();
          return json(200, { items: versions });
        }

        if (route === "POST /patients/{id}/plans") {
          requireRole(auth, "profesional", "admin_clinica");
          if (!(await deps.patients.exists(auth.tenantId, patientId))) throw new NotFound();
          const body = PlanBody.parse(parseJsonBody(event.body));
          await assertExercisesAssignable(deps.exercises, auth.tenantId, body.items);
          const plan = Plan.parse({
            ...body,
            tenantId: auth.tenantId,
            patientId,
            planId: newId("pla"),
            version: 1,
            createdBy: auth.profileId,
            createdAt: now().toISOString(),
          });
          await deps.plans.createPlan(plan);
          return json(201, plan);
        }

        if (route === "PUT /patients/{id}/plans/{planId}") {
          requireRole(auth, "profesional", "admin_clinica");
          const planId = PlanId.parse(event.pathParameters?.planId);
          if (!(await deps.patients.exists(auth.tenantId, patientId))) throw new NotFound();
          const body = PlanVersionBody.parse(parseJsonBody(event.body));
          const pointer = await deps.plans.getCurrentPointer(auth.tenantId, patientId);
          if (!pointer || pointer.planId !== planId) throw new NotFound();
          if (pointer.version !== body.basedOnVersion) {
            return problem(409, "La pauta ha cambiado mientras la editabas. Recarga para ver la versión actual.", {
              currentVersion: pointer.version,
            });
          }
          await assertExercisesAssignable(deps.exercises, auth.tenantId, body.items);
          const { basedOnVersion, ...rest } = body;
          const plan = Plan.parse({
            ...rest,
            tenantId: auth.tenantId,
            patientId,
            planId,
            version: basedOnVersion + 1,
            createdBy: auth.profileId,
            createdAt: now().toISOString(),
          });
          await deps.plans.addVersion(plan);
          return json(201, plan);
        }

        return problem(405, "Método no permitido");
      } catch (err) {
        if (err instanceof NotFound) return problem(404, "No encontrado");
        if (err instanceof PlanVersionConflictError) {
          return problem(409, "La pauta ha cambiado mientras la editabas. Recarga para ver la versión actual.");
        }
        throw err;
      }
    });
}

let real: ReturnType<typeof makePlansHandler> | undefined;

/** Se construye en la primera invocación para que los tests puedan importar makePlansHandler sin AWS. */
export const handler = (event: APIGatewayProxyEventV2WithJWTAuthorizer) => {
  if (!real) {
    const db = createDocumentClient();
    const table = tableName();
    real = makePlansHandler({
      plans: new PlansRepository(db, table),
      exercises: new ExercisesRepository(db, table),
      patients: patientDirectory(new PatientsRepository(db, table)),
    });
  }
  return real(event);
};
