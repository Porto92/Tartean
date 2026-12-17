import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { z } from "zod";
import { Exercise, newId } from "@tartean/domain";
import { createDocumentClient, tableName } from "../data/client.js";
import { ExercisesRepository } from "../data/exercises-repository.js";
import { authFromEvent, UnauthorizedError } from "../http/auth.js";
import { json, problem } from "../http/response.js";

const repo = new ExercisesRepository(createDocumentClient(), tableName());

/** Lo que envía el cliente: el servidor pone tenant, ids, autor y fechas. */
const CreateExerciseBody = Exercise.omit({
  tenantId: true,
  exerciseId: true,
  createdBy: true,
  createdAt: true,
  updatedAt: true,
});

export const handler = async (event: APIGatewayProxyEventV2WithJWTAuthorizer) => {
  try {
    const auth = authFromEvent(event);
    if (auth.role === "paciente") return problem(403, "Solo los profesionales gestionan la biblioteca");

    if (event.requestContext.http.method === "GET") {
      const { items } = await repo.list(auth.tenantId);
      return json(200, { items });
    }

    if (event.requestContext.http.method === "POST") {
      const body = CreateExerciseBody.parse(JSON.parse(event.body ?? "{}"));
      const now = new Date().toISOString();
      const exercise = Exercise.parse({
        ...body,
        tenantId: auth.tenantId,
        exerciseId: newId("exe"),
        createdBy: auth.profileId,
        createdAt: now,
        updatedAt: now,
      });
      await repo.create(exercise);
      return json(201, exercise);
    }

    return problem(405, "Método no permitido");
  } catch (err) {
    if (err instanceof UnauthorizedError) return problem(401, "No autorizado");
    if (err instanceof z.ZodError) return problem(400, "Datos no válidos", err.issues);
    if (err instanceof SyntaxError) return problem(400, "JSON no válido");
    console.error(err);
    return problem(500, "Error interno");
  }
};
