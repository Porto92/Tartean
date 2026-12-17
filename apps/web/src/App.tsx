import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import { LoginPage } from "./auth/LoginPage";
import { AppLayout } from "./layout/AppLayout";
import { ExercisesPage, MessagesPage } from "./pages/Pages";
import { NewPatientPage } from "./pages/patients/NewPatientPage";
import { PatientDetailPage } from "./pages/patients/PatientDetailPage";
import { PatientsPage } from "./pages/patients/PatientsPage";
import { Button } from "./ui";

function Notice({ title, children, action }: { title: string; children: string; action?: { label: string; run: () => void } }) {
  return (
    <main className="login">
      <section className="login-card">
        <h1 className="title-md">{title}</h1>
        <p className="body login-intro">{children}</p>
        {action ? <Button onClick={action.run}>{action.label}</Button> : null}
      </section>
    </main>
  );
}

export function App() {
  const { status, me, signOut } = useAuth();

  if (status === "loading") {
    return (
      <main className="login">
        <p role="status" className="body">
          Cargando…
        </p>
      </main>
    );
  }
  if (status !== "signed-in") return <LoginPage />;
  if (me?.role === "paciente") {
    return (
      <Notice title="Esta web es para profesionales" action={{ label: "Cerrar sesión", run: signOut }}>
        Tu cuenta es de paciente. Usa la app de Tartean en tu móvil para ver tus ejercicios.
      </Notice>
    );
  }

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/pacientes" replace />} />
        <Route path="pacientes" element={<PatientsPage />} />
        <Route path="pacientes/nuevo" element={<NewPatientPage />} />
        <Route path="pacientes/:id" element={<PatientDetailPage />} />
        <Route path="ejercicios/*" element={<ExercisesPage />} />
        <Route path="mensajes" element={<MessagesPage />} />
        <Route path="*" element={<Navigate to="/pacientes" replace />} />
      </Route>
    </Routes>
  );
}
