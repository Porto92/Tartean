import type { APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { z } from "zod";
import { ForbiddenError, UnauthorizedError } from "./auth.js";
import { problem } from "./response.js";

/** Traduce los errores conocidos a respuestas HTTP y oculta los demás (sin filtrar detalles internos). */
export async function handleErrors(fn: () => Promise<APIGatewayProxyStructuredResultV2>) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof UnauthorizedError) return problem(401, "No autorizado");
    if (err instanceof ForbiddenError) return problem(403, "No tienes permiso para esta acción");
    if (err instanceof z.ZodError) return problem(400, "Datos no válidos", err.issues);
    if (err instanceof SyntaxError) return problem(400, "JSON no válido");
    console.error(err);
    return problem(500, "Error interno");
  }
}

export function parseJsonBody(body: string | undefined): unknown {
  return JSON.parse(body ?? "{}");
}
