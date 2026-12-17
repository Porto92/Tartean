import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { request, setApi } from "./fake-api";
import { exId, makeExercise, renderAt } from "./test-utils";

vi.mock("../../auth/AuthContext", async () => {
  const utils = await import("./fake-api");
  return { useAuth: () => ({ api: utils.fakeApi }) };
});

const user = () => userEvent.setup();

async function fillBasics(u: ReturnType<typeof user>) {
  await u.type(screen.getByLabelText("Título"), "Rotación externa ficticia");
  await u.type(screen.getByLabelText("Zona del cuerpo"), "Hombro");
  await u.type(screen.getByLabelText("Paso 1"), "Codo pegado al cuerpo");
  await u.click(within(screen.getByRole("group", { name: "Material" })).getByRole("button", { name: "Banda elástica" }));
}

const created = makeExercise(7, { title: "Rotación externa ficticia" });

describe("crear ejercicio", () => {
  it("crea con material y el feedback por defecto (dolor 0-10)", async () => {
    setApi((m, p) => (m === "POST" ? created : p.startsWith("/exercises/") ? created : { items: [] }));
    const u = user();
    renderAt("/nuevo");
    await fillBasics(u);
    await u.type(screen.getByLabelText("Objetivo (opcional)"), "Ganar rotación");
    await u.click(screen.getByRole("button", { name: "Crear ejercicio" }));

    await waitFor(() => expect(request).toHaveBeenCalledWith("POST", "/exercises", expect.anything()));
    const body = request.mock.calls.find((c) => c[0] === "POST")![2] as Record<string, unknown>;
    expect(body).toEqual({
      title: "Rotación externa ficticia",
      bodyZone: "Hombro",
      goal: "Ganar rotación",
      difficulty: "media",
      steps: ["Codo pegado al cuerpo"],
      commonMistakes: [],
      materials: ["banda_elastica"],
      media: [],
      feedbackFields: [{ kind: "scale", key: "dolor", label: "Dolor", min: 0, max: 10, minLabel: "Nada", maxLabel: "Máximo" }],
    });
    expect(await screen.findByRole("heading", { name: "Rotación externa ficticia" })).toBeInTheDocument();
  });

  it("añade escalas, sí/no y texto libre", async () => {
    setApi(() => created);
    const u = user();
    renderAt("/nuevo");
    await fillBasics(u);
    await u.click(screen.getByRole("button", { name: "Añadir escala" }));
    await u.type(screen.getByLabelText("Etiqueta de pregunta 2"), "Dificultad percibida");
    await u.type(screen.getByLabelText("Texto del mínimo de pregunta 2"), "Fácil");
    await u.type(screen.getByLabelText("Texto del máximo de pregunta 2"), "Muy difícil");
    await u.click(screen.getByRole("button", { name: "Añadir sí o no" }));
    await u.type(screen.getByLabelText("Etiqueta de pregunta 3"), "¿Has podido completarlo?");
    await u.click(screen.getByRole("button", { name: "Añadir texto libre" }));
    await u.type(screen.getByLabelText("Etiqueta de pregunta 4"), "Comentarios");
    await u.click(screen.getByRole("button", { name: "Crear ejercicio" }));

    await waitFor(() => expect(request).toHaveBeenCalledWith("POST", "/exercises", expect.anything()));
    const body = request.mock.calls.find((c) => c[0] === "POST")![2] as { feedbackFields: unknown[] };
    expect(body.feedbackFields).toEqual([
      { kind: "scale", key: "dolor", label: "Dolor", min: 0, max: 10, minLabel: "Nada", maxLabel: "Máximo" },
      { kind: "scale", key: "dificultad_percibida", label: "Dificultad percibida", min: 0, max: 10, minLabel: "Fácil", maxLabel: "Muy difícil" },
      { kind: "boolean", key: "has_podido_completarlo", label: "¿Has podido completarlo?" },
      { kind: "text", key: "comentarios", label: "Comentarios", maxLength: 500 },
    ]);
  });

  it("no deja guardar con claves de feedback duplicadas", async () => {
    setApi(() => created);
    const u = user();
    renderAt("/nuevo");
    await fillBasics(u);
    await u.click(screen.getByRole("button", { name: "Añadir escala" }));
    await u.type(screen.getByLabelText("Etiqueta de pregunta 2"), "dolor");
    await u.click(screen.getByRole("button", { name: "Crear ejercicio" }));
    expect((await screen.findAllByText(/se llaman igual/)).length).toBeGreaterThan(0);
    expect(request).not.toHaveBeenCalled();
  });

  it("avisa de lo que falta y no llama a la API", async () => {
    setApi(() => created);
    const u = user();
    renderAt("/nuevo");
    await u.click(screen.getByRole("button", { name: "Crear ejercicio" }));
    const alert = await screen.findByText("Revisa estos puntos antes de guardar:");
    const summary = alert.closest("[role=alert]") as HTMLElement;
    expect(within(summary).getByText("Escribe un título.")).toBeInTheDocument();
    expect(within(summary).getByText("Indica la zona del cuerpo.")).toBeInTheDocument();
    expect(within(summary).getByText("Añade al menos un paso.")).toBeInTheDocument();
    expect(within(summary).getByText(/Elige el material/)).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  it("valida que el máximo de la escala sea mayor que el mínimo", async () => {
    setApi(() => created);
    const u = user();
    renderAt("/nuevo");
    await fillBasics(u);
    const max = screen.getByLabelText("Máximo de pregunta 1");
    await u.clear(max);
    await u.type(max, "0");
    await u.click(screen.getByRole("button", { name: "Crear ejercicio" }));
    expect((await screen.findAllByText("El máximo debe ser mayor que el mínimo.")).length).toBeGreaterThan(0);
  });

  it("reordena los pasos con los botones subir y bajar", async () => {
    setApi(() => created);
    const u = user();
    renderAt("/nuevo");
    await u.type(screen.getByLabelText("Paso 1"), "Primero");
    await u.click(screen.getByRole("button", { name: "Añadir paso" }));
    await u.type(screen.getByLabelText("Paso 2"), "Segundo");
    expect(screen.getByRole("button", { name: "Subir paso 1" })).toBeDisabled();
    await u.click(screen.getByRole("button", { name: "Bajar paso 1" }));
    expect(screen.getByLabelText("Paso 1")).toHaveValue("Segundo");
    expect(screen.getByLabelText("Paso 2")).toHaveValue("Primero");
    await u.click(screen.getByRole("button", { name: "Quitar paso 1" }));
    expect(screen.getByLabelText("Paso 1")).toHaveValue("Primero");
  });

  it("valida tipo y tamaño del fichero antes de subir", async () => {
    setApi(() => created);
    const u = userEvent.setup({ applyAccept: false });
    renderAt("/nuevo");
    const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
    await u.upload(input, new File(["x"], "clip.avi", { type: "video/x-msvideo" }));
    expect(await screen.findByText("Ese formato no vale. Elige un vídeo .mp4 o .mov.")).toBeInTheDocument();
    const big = new File(["x"], "grande.mp4", { type: "video/mp4" });
    Object.defineProperty(big, "size", { value: 201 * 1024 * 1024 });
    await u.upload(input, big);
    expect(await screen.findByText(/pesa demasiado/)).toBeInTheDocument();
    // un .mov sin tipo MIME (pasa en algunos navegadores) se acepta por la extensión
    await u.upload(input, new File(["x"], "clip.mov", { type: "" }));
    expect(await screen.findByText("Vídeo elegido: clip.mov")).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });
});

describe("editar ejercicio", () => {
  it("envía también los medios actuales al guardar (la API los reemplaza)", async () => {
    const withVideo = makeExercise(3, { media: [{ kind: "video", key: "k", durationSeconds: 30 }] });
    setApi((m, p) => (p.endsWith("/url") ? { url: "https://s3.test/v.mp4", expiresInSeconds: 60 } : m === "PUT" ? withVideo : withVideo));
    const u = user();
    renderAt(`/${withVideo.exerciseId}/editar`);
    const title = await screen.findByLabelText("Título");
    await u.clear(title);
    await u.type(title, "Otro título ficticio");
    await u.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("PUT", `/exercises/${withVideo.exerciseId}`, expect.anything()));
    const body = request.mock.calls.find((c) => c[0] === "PUT")![2] as { media: unknown; title: string };
    expect(body.title).toBe("Otro título ficticio");
    expect(body.media).toEqual(withVideo.media);
  });

  it("un ejercicio del catálogo no se edita: lleva a su vista", async () => {
    const cat = makeExercise(4, { source: "catalog", title: "Del catálogo ficticio" });
    setApi(() => cat);
    renderAt(`/${cat.exerciseId}/editar`);
    expect(await screen.findByRole("heading", { name: "Del catálogo ficticio" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Título")).not.toBeInTheDocument();
  });
});

describe("catálogo y archivado", () => {
  it("copia un ejercicio del catálogo a la biblioteca", async () => {
    const cat = makeExercise(5, { source: "catalog", title: "Puente de glúteo ficticio" });
    const copy = makeExercise(6, { title: "Puente de glúteo ficticio" });
    setApi((m, p) => (m === "POST" ? copy : p === `/exercises/${copy.exerciseId}` ? copy : cat));
    const u = user();
    renderAt(`/${cat.exerciseId}`);
    expect(await screen.findByText(/Catálogo común/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Archivar" })).not.toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Copiar a mi biblioteca" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("POST", `/exercises/${cat.exerciseId}/copy`));
    expect(await screen.findByText(/copiado a tu biblioteca/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Editar ejercicio" })).toBeInTheDocument();
  });

  it("archiva solo tras confirmar", async () => {
    const own = makeExercise(8, { title: "Plancha ficticia" });
    setApi((m, p) => (m === "POST" ? { ...own, archived: true } : p.startsWith("/exercises?") ? { items: [] } : own));
    const u = user();
    renderAt(`/${own.exerciseId}`);
    await u.click(await screen.findByRole("button", { name: "Archivar" }));
    expect(screen.getByRole("alertdialog", { name: "¿Archivar este ejercicio?" })).toBeInTheDocument();
    expect(request).not.toHaveBeenCalledWith("POST", expect.anything());
    await u.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Archivar" }));
    await u.click(screen.getByRole("button", { name: "Sí, archivar" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("POST", `/exercises/${own.exerciseId}/archive`));
    expect(exId(8)).toBe(own.exerciseId);
  });
});
