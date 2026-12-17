import { Route, Routes } from "react-router-dom";
import { ExerciseDetailPage } from "./ExerciseDetailPage";
import { ExerciseFormPage } from "./ExerciseFormPage";
import { ExercisesListPage } from "./ExercisesListPage";

/** Rutas de /ejercicios (montadas con path="ejercicios/*" en App). */
export function ExercisesRoutes() {
  return (
    <Routes>
      <Route index element={<ExercisesListPage />} />
      <Route path="nuevo" element={<ExerciseFormPage />} />
      <Route path=":id" element={<ExerciseDetailPage />} />
      <Route path=":id/editar" element={<ExerciseFormPage />} />
    </Routes>
  );
}
