import { EmptyState } from "./EmptyState";

function Page({ title, children, empty }: { title: string; children: string; empty: string }) {
  return (
    <>
      <h1 className="title-lg page-title">{title}</h1>
      <EmptyState title={empty}>{children}</EmptyState>
    </>
  );
}

export function PatientsPage() {
  return (
    <Page title="Pacientes" empty="Aún no hay pacientes">
      Cuando des de alta a tu primer paciente, aparecerá aquí con su pauta y su evolución.
    </Page>
  );
}

export { ExercisesRoutes as ExercisesPage } from "./exercises/ExercisesRoutes";

export function MessagesPage() {
  return (
    <Page title="Mensajes" empty="No tienes mensajes">
      Las conversaciones con tus pacientes aparecerán aquí.
    </Page>
  );
}
