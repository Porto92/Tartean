import { addDays, currentStreak, doseLabel, estimateMinutes, greeting, materialLabels, progressMessages, totalMinutes, weekAdherence } from "../src/today/logic";

describe("tiempo estimado", () => {
  it("cuenta repeticiones, series y descansos, redondeando hacia arriba", () => {
    // 3 × 12 × 4 s = 144 s + 2 descansos de 30 s = 204 s -> 4 min
    expect(estimateMinutes({ sets: 3, reps: 12 })).toBe(4);
  });
  it("usa el tiempo de mantenimiento si lo hay y duplica con los dos lados", () => {
    // 2 × 1 × 30 s × 2 lados = 120 s + 30 s de descanso = 150 s -> 3 min
    expect(estimateMinutes({ sets: 2, holdSeconds: 30, side: "ambos" })).toBe(3);
  });
  it("nunca baja de 1 minuto y suma el total", () => {
    expect(estimateMinutes({ sets: 1, reps: 1 })).toBe(1);
    expect(totalMinutes([{ dose: { sets: 1, reps: 1 } }, { dose: { sets: 3, reps: 12 } }] as never)).toBe(5);
  });
});

describe("textos", () => {
  it("dosis", () => {
    expect(doseLabel({ sets: 3, reps: 12 })).toBe("3 × 12");
    expect(doseLabel({ sets: 3, holdSeconds: 30 })).toBe("3 × 30 s");
    expect(doseLabel({ sets: 1 })).toBe("1 serie");
  });
  it("material sin 'ninguno'", () => {
    expect(materialLabels(["banda_elastica", "ninguno"])).toEqual(["Banda elástica"]);
    expect(materialLabels(["ninguno"])).toEqual([]);
  });
  it("saludo según la hora", () => {
    expect([greeting(8), greeting(16), greeting(22)]).toEqual(["Buenos días", "Buenas tardes", "Buenas noches"]);
  });
});

describe("racha y semana", () => {
  const today = "2026-12-19"; // sábado
  it("cuenta días seguidos hasta hoy", () => {
    expect(currentStreak(new Set(["2026-12-19", "2026-12-18", "2026-12-17", "2026-12-15"]), today)).toBe(3);
  });
  it("si hoy aún no has hecho nada, la racha de ayer sigue viva", () => {
    expect(currentStreak(new Set(["2026-12-18", "2026-12-17"]), today)).toBe(2);
  });
  it("se acaba si ayer tampoco hubo", () => {
    expect(currentStreak(new Set(["2026-12-17"]), today)).toBe(0);
  });
  it("cruza cambios de mes y año", () => {
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(currentStreak(new Set(["2027-01-01", "2026-12-31"]), "2027-01-01")).toBe(2);
  });
  it("adherencia de la semana: lunes a hoy", () => {
    expect(weekAdherence(new Set(["2026-12-14", "2026-12-16", "2026-12-19", "2026-12-13"]), today, 6)).toEqual({ done: 3, elapsed: 6 });
  });
  it("mensajes en positivo, sin nada si no hay logros", () => {
    expect(progressMessages(0, { done: 0, elapsed: 3 })).toEqual([]);
    expect(progressMessages(3, { done: 3, elapsed: 4 })).toEqual(["Llevas 3 días seguidos. Buen ritmo.", "Esta semana has hecho ejercicio 3 de 4 días."]);
  });
});
