import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Exercise } from "@tartean/domain";
import type { ExerciseDto } from "../../api/exercises";
import { ExercisesRoutes } from "./ExercisesRoutes";

/** Datos ficticios para las pruebas. */
const hex = (n: number) => n.toString(16).padStart(32, "0");
export const exId = (n: number) => `exe_${hex(n)}`;
export const TENANT = `ten_${hex(1)}`;

export function makeExercise(n: number, over: Partial<ExerciseDto> = {}): ExerciseDto {
  return {
    tenantId: TENANT,
    exerciseId: exId(n),
    title: `Ejercicio ficticio ${n}`,
    bodyZone: "Hombro",
    goal: "Ganar movilidad",
    difficulty: "media",
    steps: ["Siéntate recto", "Eleva el brazo"],
    commonMistakes: ["Encoger el hombro"],
    materials: ["esterilla"],
    media: [],
    feedbackFields: [{ kind: "scale", key: "dolor", label: "Dolor", min: 0, max: 10, minLabel: "Nada", maxLabel: "Máximo" }],
    archived: false,
    createdBy: `pro_${hex(2)}`,
    createdAt: "2026-01-01T10:00:00.000Z",
    updatedAt: "2026-01-01T10:00:00.000Z",
    source: "own",
    ...over,
  } as ExerciseDto;
}

import { request } from "./fake-api";

export function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[`/ejercicios${path === "/" ? "" : path}`]}>
      <Routes>
        <Route path="ejercicios/*" element={<ExercisesRoutes />} />
      </Routes>
    </MemoryRouter>,
  );
}

export { request, setApi } from "./fake-api";
export type { Exercise };
