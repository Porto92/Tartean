import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { request, setApi } from "./fake-api";
import { makeExercise, renderAt } from "./test-utils";

vi.mock("../../auth/AuthContext", async () => {
  const utils = await import("./fake-api");
  return { useAuth: () => ({ api: utils.fakeApi }) };
});
vi.mock("../../api/media", async (orig) => ({ ...(await orig<typeof import("../../api/media")>()), readVideoDuration: vi.fn(async () => 42) }));

/** XMLHttpRequest falso: el test decide cuándo hay progreso, éxito o fallo. */
class FakeXhr {
  static all: FakeXhr[] = [];
  method = "";
  url = "";
  headers: [string, string][] = [];
  body: unknown;
  status = 0;
  upload: { onprogress: ((e: unknown) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;
  constructor() {
    FakeXhr.all.push(this);
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(n: string, v: string) {
    this.headers.push([n, v]);
  }
  send(body: unknown) {
    this.body = body;
  }
  abort() {
    this.onabort?.();
  }
  progress(loaded: number, total: number) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total });
  }
  finish(status = 200) {
    this.status = status;
    this.onload?.();
  }
}
const last = () => FakeXhr.all[FakeXhr.all.length - 1]!;

const HEADERS = { "content-type": "video/mp4", "content-length": "1234" };
const pending = "uploads-pending/TENANT/exe/video.mp4";
const base = makeExercise(9, { title: "Puente ficticio" });
const withVideo = makeExercise(9, { title: "Puente ficticio", media: [{ kind: "video", key: "final.mp4", durationSeconds: 42 }] });

function video(name = "clip.mp4", type = "video/mp4") {
  const f = new File(["x".repeat(1234)], name, { type });
  return f;
}

beforeEach(() => {
  FakeXhr.all = [];
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
});
afterEach(() => vi.unstubAllGlobals());

function apiForEdit(over: { confirmFails?: boolean } = {}) {
  setApi((m, p) => {
    if (p.endsWith("/media/upload-url")) return { key: pending, uploadUrl: "https://s3.test/put", method: "PUT", expiresInSeconds: 300, headers: HEADERS };
    if (p.endsWith("/media/confirm")) return withVideo;
    if (p.endsWith("/url")) return { url: "https://s3.test/ver.mp4", expiresInSeconds: 300 };
    return base;
  });
  void over;
}

describe("subida de vídeo", () => {
  it("sube con progreso real, cabeceras exactas y confirma con la duración", async () => {
    apiForEdit();
    const u = userEvent.setup();
    renderAt(`/${base.exerciseId}/editar`);
    await screen.findByLabelText("Título");
    await u.upload(document.querySelector<HTMLInputElement>("input[type=file]")!, video());

    await waitFor(() => expect(FakeXhr.all).toHaveLength(1));
    expect(request).toHaveBeenCalledWith("POST", `/exercises/${base.exerciseId}/media/upload-url`, { contentType: "video/mp4", sizeBytes: 1234 });
    const xhr = last();
    expect(xhr.method).toBe("PUT");
    expect(xhr.url).toBe("https://s3.test/put");
    expect(xhr.headers).toEqual([
      ["content-type", "video/mp4"],
      ["content-length", "1234"],
    ]);

    act(() => xhr.progress(617, 1234));
    expect(screen.getByRole("progressbar", { name: "Progreso de la subida" })).toHaveValue(50);
    act(() => xhr.progress(1234, 1234));
    expect(screen.getByRole("progressbar")).toHaveValue(100);

    act(() => xhr.finish(200));
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith("POST", `/exercises/${base.exerciseId}/media/confirm`, { key: pending, durationSeconds: 42 }),
    );
    expect(await screen.findByText("Vídeo subido.")).toBeInTheDocument();
    // la vista previa usa la URL firmada
    await waitFor(() => expect(document.querySelector("video")?.getAttribute("src")).toBe("https://s3.test/ver.mp4"));
  });

  it("si falla la subida muestra el mensaje y permite reintentar", async () => {
    apiForEdit();
    const u = userEvent.setup();
    renderAt(`/${base.exerciseId}/editar`);
    await screen.findByLabelText("Título");
    await u.upload(document.querySelector<HTMLInputElement>("input[type=file]")!, video());
    await waitFor(() => expect(FakeXhr.all).toHaveLength(1));
    act(() => last().progress(300, 1234));
    act(() => last().onerror?.());

    const alert = await screen.findByText(/No se ha podido subir el vídeo/);
    expect(alert).toHaveTextContent("Se cortó la conexión");
    expect(request).not.toHaveBeenCalledWith("POST", expect.stringContaining("/confirm"), expect.anything());

    await u.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(FakeXhr.all).toHaveLength(2));
    act(() => last().finish(200));
    expect(await screen.findByText("Vídeo subido.")).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith("POST", `/exercises/${base.exerciseId}/media/confirm`, { key: pending, durationSeconds: 42 });
  });

  it("un fallo del almacenamiento (403) también se puede reintentar", async () => {
    apiForEdit();
    const u = userEvent.setup();
    renderAt(`/${base.exerciseId}/editar`);
    await screen.findByLabelText("Título");
    await u.upload(document.querySelector<HTMLInputElement>("input[type=file]")!, video("toma.mov", "video/quicktime"));
    await waitFor(() => expect(FakeXhr.all).toHaveLength(1));
    act(() => last().finish(403));
    expect(await screen.findByText(/respondió 403/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("no pide URL de subida si el fichero no es válido", async () => {
    apiForEdit();
    const u = userEvent.setup({ applyAccept: false });
    renderAt(`/${base.exerciseId}/editar`);
    await screen.findByLabelText("Título");
    await u.upload(document.querySelector<HTMLInputElement>("input[type=file]")!, new File(["x"], "nota.pdf", { type: "application/pdf" }));
    expect(await screen.findByText(/Ese formato no vale/)).toBeInTheDocument();
    expect(request).not.toHaveBeenCalledWith("POST", expect.stringContaining("upload-url"), expect.anything());
    expect(FakeXhr.all).toHaveLength(0);
  });

  it("al crear con vídeo: guarda el ejercicio, sube el fichero y abre el ejercicio", async () => {
    setApi((m, p) => {
      if (p === "/exercises" && m === "POST") return base;
      if (p.endsWith("/media/upload-url")) return { key: pending, uploadUrl: "https://s3.test/put", method: "PUT", expiresInSeconds: 300, headers: HEADERS };
      if (p.endsWith("/media/confirm")) return withVideo;
      if (p.endsWith("/url")) return { url: "https://s3.test/ver.mp4", expiresInSeconds: 300 };
      return withVideo;
    });
    const u = userEvent.setup();
    renderAt("/nuevo");
    await u.type(screen.getByLabelText("Título"), "Puente ficticio");
    await u.type(screen.getByLabelText("Zona del cuerpo"), "Cadera");
    await u.type(screen.getByLabelText("Paso 1"), "Tumbado boca arriba");
    await u.click(screen.getByRole("button", { name: "Sin material" }));
    await u.upload(document.querySelector<HTMLInputElement>("input[type=file]")!, video());
    await u.click(screen.getByRole("button", { name: "Crear ejercicio" }));

    await waitFor(() => expect(FakeXhr.all).toHaveLength(1));
    act(() => last().progress(1234, 1234));
    act(() => last().finish(200));
    expect(await screen.findByRole("heading", { name: "Puente ficticio" })).toBeInTheDocument();
    expect(screen.getByText("Ejercicio creado con su vídeo.")).toBeInTheDocument();
  });

  it("si la subida falla tras crear, se puede reintentar o seguir sin vídeo", async () => {
    setApi((m, p) => {
      if (p === "/exercises" && m === "POST") return base;
      if (p.endsWith("/media/upload-url")) return { key: pending, uploadUrl: "https://s3.test/put", method: "PUT", expiresInSeconds: 300, headers: HEADERS };
      return base;
    });
    const u = userEvent.setup();
    renderAt("/nuevo");
    await u.type(screen.getByLabelText("Título"), "Puente ficticio");
    await u.type(screen.getByLabelText("Zona del cuerpo"), "Cadera");
    await u.type(screen.getByLabelText("Paso 1"), "Tumbado boca arriba");
    await u.click(screen.getByRole("button", { name: "Sin material" }));
    await u.upload(document.querySelector<HTMLInputElement>("input[type=file]")!, video());
    await u.click(screen.getByRole("button", { name: "Crear ejercicio" }));
    await waitFor(() => expect(FakeXhr.all).toHaveLength(1));
    act(() => last().onerror?.());
    expect(await screen.findByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Seguir sin vídeo" }));
    expect(await screen.findByText(/creado sin vídeo/)).toBeInTheDocument();
    // el ejercicio se creó una sola vez
    expect(request.mock.calls.filter((c) => c[0] === "POST" && c[1] === "/exercises")).toHaveLength(1);
  });
});
