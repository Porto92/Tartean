import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "../../api/client";
import { request, setApi } from "./fake-api";
import { makeExercise, renderAt } from "./test-utils";

vi.mock("../../auth/AuthContext", async () => {
  const utils = await import("./fake-api");
  return { useAuth: () => ({ api: utils.fakeApi }) };
});

const hombro = makeExercise(1, { title: "Elevación lateral ficticia", materials: ["banda_elastica", "silla"], difficulty: "baja" });
const rodilla = makeExercise(2, { title: "Sentadilla ficticia", bodyZone: "Rodilla", materials: ["pared"], difficulty: "alta", source: "catalog" });

describe("lista de ejercicios", () => {
  it("muestra tarjetas con el material siempre visible", async () => {
    setApi(() => ({ items: [hombro, rodilla] }));
    renderAt("/");
    const card = (await screen.findByRole("heading", { name: "Elevación lateral ficticia" })).closest("article")!;
    const material = within(card).getByRole("list", { name: "Material" });
    expect(within(material).getByText("Banda elástica")).toBeInTheDocument();
    expect(within(material).getByText("Silla")).toBeInTheDocument();
    expect(within(card).getByText(/Mío/)).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith("GET", "/exercises?source=all");
  });

  it("filtra por zona y origen en la API", async () => {
    setApi(() => ({ items: [hombro] }));
    renderAt("/");
    await screen.findByText("Elevación lateral ficticia");
    await userEvent.click(screen.getByRole("button", { name: "Rodilla" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("GET", "/exercises?source=all&zone=Rodilla"));
    await userEvent.click(screen.getByRole("button", { name: "Catálogo" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("GET", "/exercises?source=catalog&zone=Rodilla"));
    await userEvent.click(screen.getByRole("button", { name: "Míos" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("GET", "/exercises?source=own&zone=Rodilla"));
  });

  it("busca por título", async () => {
    setApi(() => ({ items: [hombro] }));
    renderAt("/");
    await screen.findByText("Elevación lateral ficticia");
    await userEvent.type(screen.getByLabelText("Buscar por título"), "eleva{enter}");
    await waitFor(() => expect(request).toHaveBeenCalledWith("GET", "/exercises?source=all&q=eleva"));
  });

  it("filtra por dificultad y material sobre lo cargado", async () => {
    setApi(() => ({ items: [hombro, rodilla] }));
    renderAt("/");
    await screen.findByText("Sentadilla ficticia");
    await userEvent.click(within(screen.getByRole("group", { name: "Dificultad" })).getByRole("button", { name: "Alta" }));
    expect(screen.queryByText("Elevación lateral ficticia")).not.toBeInTheDocument();
    expect(screen.getByText("Sentadilla ficticia")).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole("group", { name: "Dificultad" })).getByRole("button", { name: "Todas" }));
    await userEvent.click(within(screen.getByRole("group", { name: "Material" })).getByRole("button", { name: "Silla" }));
    expect(screen.getByText("Elevación lateral ficticia")).toBeInTheDocument();
    expect(screen.queryByText("Sentadilla ficticia")).not.toBeInTheDocument();
    // No se vuelve a llamar a la API por estos filtros
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("carga más con el cursor", async () => {
    setApi((_m, path) => (path.includes("cursor=abc") ? { items: [rodilla] } : { items: [hombro], cursor: "abc" }));
    renderAt("/");
    await userEvent.click(await screen.findByRole("button", { name: "Míos" }));
    await screen.findByText("Elevación lateral ficticia");
    await userEvent.click(await screen.findByRole("button", { name: "Cargar más" }));
    expect(await screen.findByText("Sentadilla ficticia")).toBeInTheDocument();
    expect(screen.getByText("Elevación lateral ficticia")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cargar más" })).not.toBeInTheDocument();
  });

  it("estado vacío, y vacío con filtros", async () => {
    setApi(() => ({ items: [] }));
    renderAt("/");
    expect(await screen.findByText("Tu biblioteca está vacía")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cuello" }));
    expect(await screen.findByText("Ningún ejercicio coincide con estos filtros")).toBeInTheDocument();
  });

  it("error de carga con opción de reintentar", async () => {
    let fail = true;
    setApi(() => {
      if (fail) throw new ApiError(500, "boom");
      return { items: [hombro] };
    });
    renderAt("/");
    expect(await screen.findByText("No hemos podido cargar los ejercicios")).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Elevación lateral ficticia")).toBeInTheDocument();
  });
});
