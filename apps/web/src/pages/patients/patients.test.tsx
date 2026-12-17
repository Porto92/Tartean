import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ApiError, type ApiClient } from "../../api/client";
import { Ctx as AuthContext, type AuthState } from "../../auth/AuthContext";
import { NewPatientPage } from "./NewPatientPage";
import { PatientDetailPage } from "./PatientDetailPage";
import { PatientsPage } from "./PatientsPage";

const TEN = "ten_" + "b".repeat(32);
const pid = (c: string) => "pat_" + c.repeat(32);
const patient = (c: string, name: string, status: "invitado" | "activo" | "alta" = "activo", extra = {}) => ({
  tenantId: TEN,
  patientId: pid(c),
  name,
  email: `${name.split(" ")[0]!.toLowerCase()}@ejemplo.test`,
  birthYear: 1980,
  fictitious: true,
  status,
  createdAt: "2026-03-10T09:00:00.000Z",
  ...extra,
});
const INVITATION = { invitationId: "inv_1", expiresAt: "2026-12-31T10:00:00.000Z", token: "TOKEN_FICTICIO_ABCDEF123456" };

type Handler = (method: string, path: string, body?: unknown) => unknown | Promise<unknown>;

function renderAt(path: string, handler: Handler) {
  const request = vi.fn(async (method: string, p: string, body?: unknown) => handler(method, p, body));
  const api = { request, getMe: vi.fn() } as unknown as ApiClient;
  const value = { api, status: "signed-in", me: null } as unknown as AuthState;
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/pacientes" element={<PatientsPage />} />
          <Route path="/pacientes/nuevo" element={<NewPatientPage />} />
          <Route path="/pacientes/:id" element={<PatientDetailPage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return request;
}

describe("lista de pacientes", () => {
  it("muestra los pacientes con estado en texto y adherencia sin datos", async () => {
    renderAt("/pacientes", () => ({ items: [patient("a", "Ana Ficticia"), patient("b", "Berta Inventada", "invitado")] }));
    expect(await screen.findByRole("link", { name: "Ana Ficticia" })).toHaveAttribute("href", `/pacientes/${pid("a")}`);
    expect(screen.getByText("Invitado")).toBeInTheDocument();
    expect(screen.getAllByText("Sin datos todavía")).toHaveLength(2);
  });

  it("busca por nombre en cliente, sin tildes", async () => {
    renderAt("/pacientes", () => ({ items: [patient("a", "Ángela Ficticia"), patient("b", "Berta Inventada")] }));
    await screen.findByText("Berta Inventada");
    await userEvent.type(screen.getByLabelText("Buscar por nombre"), "angela");
    expect(screen.queryByText("Berta Inventada")).not.toBeInTheDocument();
    expect(screen.getByText("Ángela Ficticia")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Buscar por nombre"));
    await userEvent.type(screen.getByLabelText("Buscar por nombre"), "zzz");
    expect(screen.getByText("Nadie coincide con tu búsqueda")).toBeInTheDocument();
  });

  it("filtra por estado pidiéndolo a la API", async () => {
    const req = renderAt("/pacientes", (_m, path) =>
      path.includes("status=alta") ? { items: [patient("c", "Carla Alta", "alta")] } : { items: [patient("a", "Ana Ficticia")] },
    );
    await screen.findByText("Ana Ficticia");
    await userEvent.click(screen.getByRole("button", { name: "De alta" }));
    expect(await screen.findByText("Carla Alta")).toBeInTheDocument();
    expect(req).toHaveBeenLastCalledWith("GET", "/patients?status=alta");
    expect(screen.getByRole("button", { name: "De alta" })).toHaveAttribute("aria-pressed", "true");
  });

  it("carga más con el cursor", async () => {
    const req = renderAt("/pacientes", (_m, path) =>
      path.includes("cursor=CUR1") ? { items: [patient("b", "Berta Inventada")] } : { items: [patient("a", "Ana Ficticia")], cursor: "CUR1" },
    );
    await screen.findByText("Ana Ficticia");
    await userEvent.click(screen.getByRole("button", { name: "Cargar más" }));
    expect(await screen.findByText("Berta Inventada")).toBeInTheDocument();
    expect(screen.getByText("Ana Ficticia")).toBeInTheDocument();
    expect(req).toHaveBeenLastCalledWith("GET", "/patients?cursor=CUR1");
    expect(screen.queryByRole("button", { name: "Cargar más" })).not.toBeInTheDocument();
  });

  it("estado vacío", async () => {
    renderAt("/pacientes", () => ({ items: [] }));
    expect(await screen.findByText("Aún no hay pacientes")).toBeInTheDocument();
  });

  it("estado de error con reintento", async () => {
    let fail = true;
    renderAt("/pacientes", () => {
      if (fail) throw new ApiError(500, "Error 500");
      return { items: [patient("a", "Ana Ficticia")] };
    });
    expect(await screen.findByText("No hemos podido cargar los pacientes")).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Ana Ficticia")).toBeInTheDocument();
  });
});

describe("alta de paciente", () => {
  it("valida en cliente sin llamar a la API", async () => {
    const req = renderAt("/pacientes/nuevo", () => ({}));
    await userEvent.type(screen.getByLabelText("Email"), "no-es-email");
    await userEvent.click(screen.getByRole("button", { name: "Crear paciente e invitar" }));
    expect(screen.getByText("Escribe el nombre del paciente.")).toBeInTheDocument();
    expect(screen.getByText(/Revisa el email/)).toBeInTheDocument();
    expect(req).not.toHaveBeenCalled();
  });

  it("crea el paciente ficticio y muestra enlace y código una sola vez", async () => {
    const req = renderAt("/pacientes/nuevo", () => ({ patient: patient("a", "Ana Ficticia", "invitado"), invitation: INVITATION }));
    expect(screen.getByLabelText("Paciente ficticio")).toBeChecked();
    await userEvent.type(screen.getByLabelText("Nombre"), "Ana Ficticia");
    await userEvent.type(screen.getByLabelText("Email"), "ana@ejemplo.test");
    await userEvent.type(screen.getByLabelText(/Año de nacimiento/), "1980");
    await userEvent.click(screen.getByRole("button", { name: "Crear paciente e invitar" }));
    expect(req).toHaveBeenCalledWith("POST", "/patients", { name: "Ana Ficticia", email: "ana@ejemplo.test", birthYear: 1980, fictitious: true });
    expect(await screen.findByDisplayValue(`tartean://invitacion?token=${INVITATION.token}`)).toBeInTheDocument();
    expect(screen.getByDisplayValue(INVITATION.token)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/solo se muestra esta vez.*Caduca el 31 de diciembre de 2026/);
  });

  it("muestra el error de la API", async () => {
    renderAt("/pacientes/nuevo", () => {
      throw new ApiError(400, "Por ahora solo se admiten pacientes ficticios");
    });
    await userEvent.type(screen.getByLabelText("Nombre"), "Ana Ficticia");
    await userEvent.type(screen.getByLabelText("Email"), "ana@ejemplo.test");
    await userEvent.click(screen.getByRole("button", { name: "Crear paciente e invitar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("solo se admiten pacientes ficticios");
  });
});

describe("ficha del paciente", () => {
  const route = (c: string) => `/pacientes/${pid(c)}`;

  it("muestra cabecera, fechas y pestañas con estados vacíos", async () => {
    renderAt(route("a"), () => patient("a", "Ana Ficticia", "alta", { dischargedAt: "2026-06-01T09:00:00.000Z" }));
    expect(await screen.findByRole("heading", { name: "Ana Ficticia" })).toBeInTheDocument();
    expect(screen.getByText("De alta")).toBeInTheDocument();
    expect(screen.getByText("1 de junio de 2026")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dar de alta clínica" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(4);
    await userEvent.click(screen.getByRole("tab", { name: "Mensajes" }));
    expect(screen.getByText("No hay mensajes todavía")).toBeInTheDocument();
  });

  it("404 muestra un mensaje amable", async () => {
    renderAt(route("a"), () => {
      throw new ApiError(404, "Paciente no encontrado");
    });
    expect(await screen.findByText("No encontramos a este paciente")).toBeInTheDocument();
  });

  it("edita el contacto de un invitado, incluido el email", async () => {
    const req = renderAt(route("a"), (m, _p, body) => (m === "PATCH" ? { ...patient("a", "Ana Ficticia", "invitado"), ...(body as object) } : patient("a", "Ana Ficticia", "invitado")));
    await screen.findByRole("heading", { name: "Ana Ficticia" });
    await userEvent.click(screen.getByRole("button", { name: "Editar contacto" }));
    const email = screen.getByLabelText("Email");
    await userEvent.clear(email);
    await userEvent.type(email, "nuevo@ejemplo.test");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("Hemos guardado los cambios.")).toBeInTheDocument();
    expect(req).toHaveBeenCalledWith("PATCH", `/patients/${pid("a")}`, { email: "nuevo@ejemplo.test" });
    expect(screen.getByText("nuevo@ejemplo.test")).toBeInTheDocument();
  });

  it("con la cuenta activa el email está bloqueado", async () => {
    renderAt(route("a"), () => patient("a", "Ana Ficticia", "activo"));
    await screen.findByRole("heading", { name: "Ana Ficticia" });
    await userEvent.click(screen.getByRole("button", { name: "Editar contacto" }));
    expect(screen.getByLabelText("Email")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Reenviar invitación" })).not.toBeInTheDocument();
  });

  it("explica el 409 al cambiar el email", async () => {
    renderAt(route("a"), (m) => {
      if (m === "PATCH") throw new ApiError(409, "El email solo se puede cambiar...");
      return patient("a", "Ana Ficticia", "invitado");
    });
    await screen.findByRole("heading", { name: "Ana Ficticia" });
    await userEvent.click(screen.getByRole("button", { name: "Editar contacto" }));
    const email = screen.getByLabelText("Email");
    await userEvent.clear(email);
    await userEvent.type(email, "otro@ejemplo.test");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("ya no se puede cambiar porque el paciente ha activado su cuenta");
  });

  it("reenvía la invitación y muestra el nuevo enlace", async () => {
    const req = renderAt(route("a"), (m) => (m === "POST" ? { invitation: INVITATION } : patient("a", "Ana Ficticia", "invitado")));
    await screen.findByRole("heading", { name: "Ana Ficticia" });
    await userEvent.click(screen.getByRole("button", { name: "Reenviar invitación" }));
    expect(await screen.findByDisplayValue(`tartean://invitacion?token=${INVITATION.token}`)).toBeInTheDocument();
    expect(req).toHaveBeenCalledWith("POST", `/patients/${pid("a")}/invitations`);
  });

  it("explica el 409 al reenviar", async () => {
    renderAt(route("a"), (m) => {
      if (m === "POST") throw new ApiError(409, "Solo se puede reenviar...");
      return patient("a", "Ana Ficticia", "invitado");
    });
    await screen.findByRole("heading", { name: "Ana Ficticia" });
    await userEvent.click(screen.getByRole("button", { name: "Reenviar invitación" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("ya no está pendiente de invitación");
  });

  it("el alta clínica pide confirmación y se puede cancelar", async () => {
    const req = renderAt(route("a"), () => patient("a", "Ana Ficticia", "activo"));
    await screen.findByRole("heading", { name: "Ana Ficticia" });
    await userEvent.click(screen.getByRole("button", { name: "Dar de alta clínica" }));
    const dialog = screen.getByRole("alertdialog", { name: "Dar de alta a Ana Ficticia" });
    expect(within(dialog).getByRole("button", { name: "Cancelar" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(req).toHaveBeenCalledTimes(1);
  });

  it("confirma el alta clínica", async () => {
    const req = renderAt(route("a"), (m) =>
      m === "POST" ? patient("a", "Ana Ficticia", "alta", { dischargedAt: "2026-06-01T09:00:00.000Z" }) : patient("a", "Ana Ficticia", "activo"),
    );
    await screen.findByRole("heading", { name: "Ana Ficticia" });
    await userEvent.click(screen.getByRole("button", { name: "Dar de alta clínica" }));
    await userEvent.click(screen.getByRole("button", { name: "Sí, dar de alta" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(req).toHaveBeenCalledWith("POST", `/patients/${pid("a")}/discharge`);
    expect(screen.getByText("El alta clínica está registrada.")).toBeInTheDocument();
    expect(screen.getByText("De alta")).toBeInTheDocument();
  });
});
