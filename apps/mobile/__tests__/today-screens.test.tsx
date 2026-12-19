import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { localDay } from "@tartean/domain";
import Today from "../app/(app)/hoy";
import ExerciseDetail from "../app/(app)/ejercicio/[index]";
import { TodayProvider } from "../src/today/TodayProvider";
import { renderThemed } from "../test-support/render";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock("../src/auth/AuthProvider", () => {
  const value = { session: { email: "paciente.ficticia@example.com" }, getToken: async () => "token", signOut: jest.fn() };
  return { useAuth: () => value };
});

const EXE = "exe_" + "b".repeat(32);
const today = (over: Record<string, unknown> = {}) => ({
  date: localDay(new Date()).date,
  status: "activa",
  items: [
    {
      index: 0,
      exerciseId: EXE,
      title: "Elevaciones laterales",
      bodyZone: "Hombro",
      difficulty: "baja",
      steps: ["Colócate de pie.", "Sube los brazos hasta el hombro."],
      commonMistakes: ["Encoger los hombros."],
      materials: ["banda_elastica"],
      mediaCount: 0,
      dose: { sets: 3, reps: 12 },
      feedbackFields: [
        { kind: "scale", key: "dolor", label: "¿Cuánto dolor has sentido?", min: 0, max: 10, minLabel: "Nada", maxLabel: "Máximo" },
        { kind: "scale", key: "dificultad", label: "¿Te ha resultado difícil?", min: 0, max: 10, minLabel: "Muy fácil", maxLabel: "Muy difícil" },
      ],
      status: "pendiente",
    },
  ],
  ...over,
});

type Handler = (url: string, init?: RequestInit) => { status: number; body?: unknown } | "offline";
let handler: Handler;
const posts: { clientRequestId: string }[] = [];
beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  posts.length = 0;
  mockParams = { index: "0" };
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    const r = handler(String(url), init);
    if (r === "offline") throw new TypeError("Network request failed");
    return { ok: r.status < 300, status: r.status, json: async () => r.body } as Response;
  }) as unknown as typeof fetch;
});

const wrap = (ui: React.ReactElement) => renderThemed(<TodayProvider>{ui}</TodayProvider>);

describe("pantalla Hoy", () => {
  it("muestra saludo, resumen y tarjetas; empezar abre el detalle", async () => {
    handler = () => ({ status: 200, body: today() });
    await wrap(<Today />);
    await waitFor(() => expect(screen.getByText("Elevaciones laterales")).toBeTruthy());
    expect(screen.getByText(/Hoy tienes 1 ejercicio/)).toBeTruthy();
    expect(screen.getByText("Banda elástica")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Empezar Elevaciones laterales" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/ejercicio/0");
  });

  it("un ejercicio hecho aparece como Hecho y todo hecho se celebra sin más", async () => {
    const t = today();
    (t.items[0] as { status: string }).status = "hecho";
    handler = () => ({ status: 200, body: t });
    await wrap(<Today />);
    await waitFor(() => expect(screen.getByText("Hecho")).toBeTruthy());
    expect(screen.getByText("Has terminado todo lo de hoy.")).toBeTruthy();
    expect(screen.getByText(/Ya llevas 1 día/)).toBeTruthy();
  });

  it("sin pauta explica qué pasa, sin culpar", async () => {
    handler = () => ({ status: 200, body: today({ status: "sin_pauta", items: [] }) });
    await wrap(<Today />);
    await waitFor(() => expect(screen.getByText("Todavía no tienes pauta")).toBeTruthy());
  });

  it("sin conexión enseña lo último guardado", async () => {
    handler = () => ({ status: 200, body: today() });
    const first = await wrap(<Today />);
    await waitFor(() => expect(screen.getByText("Elevaciones laterales")).toBeTruthy());
    await first.unmount();
    handler = () => "offline";
    await wrap(<Today />);
    await waitFor(() => expect(screen.getByText(/Sin conexión/)).toBeTruthy());
    expect(screen.getByText("Elevaciones laterales")).toBeTruthy();
  });

  it("sin conexión y sin copia guarda un error con reintento", async () => {
    handler = () => "offline";
    await wrap(<Today />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy());
  });
});

describe("detalle y feedback", () => {
  const openFeedback = async () => {
    await wrap(<ExerciseDetail />);
    await waitFor(() => expect(screen.getByText("Elevaciones laterales")).toBeTruthy());
  };

  it("el detalle muestra pasos, errores comunes, material y dosis", async () => {
    handler = () => ({ status: 200, body: today() });
    await openFeedback();
    expect(screen.getByText("1. Colócate de pie.")).toBeTruthy();
    expect(screen.getByText("• Encoger los hombros.")).toBeTruthy();
    expect(screen.getByText("Banda elástica")).toBeTruthy();
    expect(screen.getByText(/3 × 12/)).toBeTruthy();
  });

  it("flujo completo: terminar, valorar y enviar con un clientRequestId", async () => {
    handler = (url, init) => {
      if (url.endsWith("/me/executions")) {
        posts.push(JSON.parse(String(init?.body)));
        return { status: 201, body: {} };
      }
      return { status: 200, body: today() };
    };
    await openFeedback();
    await fireEvent.press(screen.getByRole("button", { name: "He terminado" }));
    // Falta valorar: no se envía y se explica con amabilidad.
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Cuéntanos cómo ha ido para poder guardarlo.")).toBeTruthy();
    expect(posts).toHaveLength(0);
    await fireEvent.press(screen.getAllByRole("radio", { name: "2 de 10" })[0]!);
    await fireEvent.press(screen.getAllByRole("radio", { name: "5 de 10" })[1]!);
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(screen.getByText("Bien hecho")).toBeTruthy());
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ exerciseId: EXE, completed: true, answers: { dolor: 2, dificultad: 5 }, setsDone: 3 });
    expect(posts[0]!.clientRequestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("sin red guarda el registro y avisa; al volver la red se envía con el mismo id, una sola vez", async () => {
    let online = false;
    handler = (url, init) => {
      if (url.endsWith("/me/executions")) {
        if (!online) return "offline";
        posts.push(JSON.parse(String(init?.body)));
        return { status: 201, body: {} };
      }
      return { status: 200, body: today() };
    };
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    try {
      await openFeedback();
      await fireEvent.press(screen.getByRole("button", { name: "He terminado" }));
      await fireEvent.press(screen.getAllByRole("radio", { name: "0 de 10, Nada" })[0]!);
      await fireEvent.press(screen.getAllByRole("radio", { name: "3 de 10" })[1]!);
      await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
      await waitFor(() => expect(screen.getByText("Bien hecho")).toBeTruthy());
      expect(screen.getByText(/Se enviará solo cuando vuelva la conexión/)).toBeTruthy();
      expect(posts).toHaveLength(0);
      const stored = JSON.parse((await AsyncStorage.getItem("tartean.pendingExecutions"))!);
      expect(stored).toHaveLength(1);

      online = true;
      await jest.advanceTimersByTimeAsync(31_000);
      await waitFor(() => expect(posts).toHaveLength(1));
      expect(posts[0]!.clientRequestId).toBe(stored[0].clientRequestId);
      await jest.advanceTimersByTimeAsync(90_000);
      expect(posts).toHaveLength(1);
      expect(JSON.parse((await AsyncStorage.getItem("tartean.pendingExecutions"))!)).toEqual([]);
    } finally {
      jest.useRealTimers();
    }
  });

  it("'No he podido' no exige valoración y responde sin culpar", async () => {
    handler = (url, init) => {
      if (url.endsWith("/me/executions")) {
        posts.push(JSON.parse(String(init?.body)));
        return { status: 201, body: {} };
      }
      return { status: 200, body: today() };
    };
    await openFeedback();
    await fireEvent.press(screen.getByRole("button", { name: "He terminado" }));
    await fireEvent.press(screen.getByRole("button", { name: "No he podido" }));
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(screen.getByText("Gracias por contárnoslo")).toBeTruthy());
    expect(posts[0]).toMatchObject({ completed: false });
    expect(posts[0]).not.toHaveProperty("setsDone");
  });
});
