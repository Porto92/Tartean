import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { z } from "zod";
import {
  CATALOG_TENANT_ID,
  effectiveFeedbackFields,
  Execution,
  ExecutionBody,
  FeedbackRangeQuery,
  localDay,
  localDayBounds,
  newId,
  validateAnswers,
  type Exercise,
  type Patient,
  type Plan,
} from "@tartean/domain";
import { createDocumentClient, tableName } from "../data/client.js";
import { ExercisesRepository } from "../data/exercises-repository.js";
import { ExecutionsRepository, type ExecutionsStore } from "../data/executions-repository.js";
import { PatientsRepository } from "../data/patients-repository.js";
import { PlansRepository, type PlansStore } from "../data/plans-repository.js";
import { authFromEvent, requireRole } from "../http/auth.js";
import { handleErrors, parseJsonBody } from "../http/handle.js";
import { json, problem } from "../http/response.js";

const PatientId = z.string().regex(/^pat_[0-9a-f]{32}$/);
/** Margen para registros hechos sin conexión que se envían más tarde. */
const MAX_LATE_DAYS = 7;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
/** Rango máximo de consulta de feedback para el profesional. */
const MAX_RANGE_DAYS = 92;

export interface ExecutionsDeps {
  plans: Pick<PlansStore, "getCurrentPointer" | "getVersion">;
  exercises: { get(tenantId: string, exerciseId: string): Promise<Exercise | undefined> };
  executions: ExecutionsStore;
  patients: { get(tenantId: string, patientId: string): Promise<Patient | undefined> };
  now?: () => Date;
}

async function currentPlan(deps: ExecutionsDeps, tenantId: string, patientId: string): Promise<Plan | undefined> {
  const pointer = await deps.plans.getCurrentPointer(tenantId, patientId);
  return pointer ? deps.plans.getVersion(tenantId, patientId, pointer.planId, pointer.version) : undefined;
}

/** Ejercicio propio de la consulta o, si no, del catálogo común. */
async function findExercise(deps: ExecutionsDeps, tenantId: string, exerciseId: string) {
  return (await deps.exercises.get(tenantId, exerciseId)) ?? (await deps.exercises.get(CATALOG_TENANT_ID, exerciseId));
}

const planActiveOn = (plan: Plan, date: string) => plan.startsOn <= date && (!plan.endsOn || plan.endsOn >= date);

export function makeExecutionsHandler(deps: ExecutionsDeps) {
  const now = deps.now ?? (() => new Date());

  return (event: APIGatewayProxyEventV2WithJWTAuthorizer) =>
    handleErrors(async () => {
      const auth = authFromEvent(event);
      const route = event.routeKey;

      // ---------- Paciente: plan de hoy ----------
      if (route === "GET /me/today") {
        requireRole(auth, "paciente");
        const today = localDay(now());
        const patient = await deps.patients.get(auth.tenantId, auth.profileId);
        if (!patient || patient.status === "alta") {
          return json(200, { date: today.date, status: "sin_tratamiento", items: [] });
        }
        const plan = await currentPlan(deps, auth.tenantId, auth.profileId);
        if (!plan) return json(200, { date: today.date, status: "sin_pauta", items: [] });
        if (!planActiveOn(plan, today.date)) {
          return json(200, { date: today.date, status: plan.startsOn > today.date ? "pauta_futura" : "pauta_terminada", startsOn: plan.startsOn, items: [] });
        }

        const { start, end } = localDayBounds(today.date);
        const done = await deps.executions.listBetween(auth.tenantId, auth.profileId, start.toISOString(), end.toISOString());
        const items = [];
        for (const [index, item] of plan.items.entries()) {
          if (!item.weekdays.includes(today.weekday)) continue;
          const exercise = await findExercise(deps, auth.tenantId, item.exerciseId);
          if (!exercise) continue; // ejercicio retirado: no se muestra
          const executions = done.filter((e) => e.exerciseId === item.exerciseId);
          items.push({
            index,
            exerciseId: exercise.exerciseId,
            title: exercise.title,
            bodyZone: exercise.bodyZone,
            difficulty: exercise.difficulty,
            steps: exercise.steps,
            commonMistakes: exercise.commonMistakes,
            materials: exercise.materials,
            mediaCount: exercise.media.length,
            dose: { sets: item.sets, reps: item.reps, holdSeconds: item.holdSeconds, side: item.side },
            notes: item.notes,
            feedbackFields: effectiveFeedbackFields(exercise.feedbackFields),
            status: executions.some((e) => e.completed) ? "hecho" : executions.length ? "intentado" : "pendiente",
          });
        }
        return json(200, { date: today.date, status: "activa", planId: plan.planId, planVersion: plan.version, items });
      }

      // ---------- Paciente: registrar un ejercicio y su feedback ----------
      if (route === "POST /me/executions") {
        requireRole(auth, "paciente");
        const body = ExecutionBody.parse(parseJsonBody(event.body));
        const current = now();
        const performedAt = body.performedAt ? new Date(body.performedAt) : current;
        if (performedAt.getTime() > current.getTime() + MAX_CLOCK_SKEW_MS) {
          return problem(400, "La fecha del registro está en el futuro");
        }
        if (current.getTime() - performedAt.getTime() > MAX_LATE_DAYS * 24 * 3600 * 1000) {
          return problem(400, `Solo se pueden registrar ejercicios de los últimos ${MAX_LATE_DAYS} días`);
        }

        const patient = await deps.patients.get(auth.tenantId, auth.profileId);
        if (!patient || patient.status === "alta") return problem(409, "Tu tratamiento no está activo");
        const plan = await currentPlan(deps, auth.tenantId, auth.profileId);
        if (!plan || !plan.items.some((i) => i.exerciseId === body.exerciseId)) {
          return problem(404, "Este ejercicio no está en tu pauta");
        }
        const exercise = await findExercise(deps, auth.tenantId, body.exerciseId);
        if (!exercise) return problem(404, "Este ejercicio no está en tu pauta");

        const issues = validateAnswers(effectiveFeedbackFields(exercise.feedbackFields), body.answers, body.completed);
        if (issues.length) return problem(400, "Revisa tus respuestas", issues);

        const recordedAt = performedAt.toISOString();
        const execution = Execution.parse({
          tenantId: auth.tenantId,
          patientId: auth.profileId,
          feedbackId: newId("fbk"),
          planId: plan.planId,
          planVersion: plan.version,
          exerciseId: body.exerciseId,
          completed: body.completed,
          setsDone: body.setsDone,
          answers: body.answers,
          recordedAt,
          localDate: localDay(performedAt).date,
          clientRequestId: body.clientRequestId,
        });
        const res = await deps.executions.record(execution);
        return json(res.status === "created" ? 201 : 200, res.execution);
      }

      // ---------- Profesional: feedback de un paciente ----------
      if (route === "GET /patients/{id}/feedback") {
        requireRole(auth, "profesional", "admin_clinica");
        const patientId = PatientId.parse(event.pathParameters?.id);
        const q = FeedbackRangeQuery.parse(event.queryStringParameters ?? {});
        const from = localDayBounds(q.from).start;
        const to = localDayBounds(q.to).end;
        if (to.getTime() - from.getTime() > (MAX_RANGE_DAYS + 1) * 24 * 3600 * 1000) {
          return problem(400, `El rango no puede superar ${MAX_RANGE_DAYS} días`);
        }
        if (!(await deps.patients.get(auth.tenantId, patientId))) return problem(404, "Paciente no encontrado");
        const items = await deps.executions.listBetween(auth.tenantId, patientId, from.toISOString(), to.toISOString());
        return json(200, { items });
      }

      return problem(405, "Método no permitido");
    });
}

let cached: ReturnType<typeof makeExecutionsHandler> | undefined;
export const handler = (event: APIGatewayProxyEventV2WithJWTAuthorizer) => {
  if (!cached) {
    const db = createDocumentClient();
    const table = tableName();
    cached = makeExecutionsHandler({
      plans: new PlansRepository(db, table),
      exercises: new ExercisesRepository(db, table),
      executions: new ExecutionsRepository(db, table),
      patients: new PatientsRepository(db, table),
    });
  }
  return cached(event);
};
