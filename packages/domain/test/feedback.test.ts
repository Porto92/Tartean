import { describe, expect, it } from "vitest";
import { DEFAULT_FEEDBACK_FIELDS, effectiveFeedbackFields, localDay, localDayBounds, validateAnswers, type FeedbackField } from "../src/index.js";

describe("día local en Europe/Madrid", () => {
  it("a las 23:30 UTC en invierno ya es el día siguiente en Madrid", () => {
    expect(localDay(new Date("2027-01-04T23:30:00Z"))).toEqual({ date: "2027-01-05", weekday: 2 });
  });

  it("a las 22:30 UTC en verano ya es el día siguiente en Madrid", () => {
    expect(localDay(new Date("2027-07-04T22:30:00Z"))).toEqual({ date: "2027-07-05", weekday: 1 });
  });

  it("los domingos son el día 7", () => {
    expect(localDay(new Date("2027-01-10T10:00:00Z")).weekday).toBe(7);
  });

  it("un día normal dura 24 h y empieza a la medianoche local", () => {
    const { start, end } = localDayBounds("2027-01-05");
    expect(start.toISOString()).toBe("2027-01-04T23:00:00.000Z");
    expect(end.toISOString()).toBe("2027-01-05T23:00:00.000Z");
  });

  it("el día del cambio a horario de verano dura 23 h", () => {
    const { start, end } = localDayBounds("2027-03-28");
    expect(start.toISOString()).toBe("2027-03-27T23:00:00.000Z");
    expect(end.toISOString()).toBe("2027-03-28T22:00:00.000Z");
  });

  it("el día del cambio a horario de invierno dura 25 h", () => {
    const { start, end } = localDayBounds("2027-10-31");
    expect(start.toISOString()).toBe("2027-10-30T22:00:00.000Z");
    expect(end.toISOString()).toBe("2027-10-31T23:00:00.000Z");
  });

  it("fin de mes y de año", () => {
    expect(localDayBounds("2027-12-31").end.toISOString()).toBe("2027-12-31T23:00:00.000Z");
  });
});

describe("validación de respuestas", () => {
  const fields: FeedbackField[] = [
    { kind: "scale", key: "dolor", label: "Dolor", min: 0, max: 10, minLabel: "Nada", maxLabel: "Máximo" },
    { kind: "boolean", key: "mareo", label: "¿Te has mareado?" },
    { kind: "text", key: "comentario", label: "Comentario", maxLength: 20 },
  ];

  it("acepta respuestas válidas y el texto es opcional", () => {
    expect(validateAnswers(fields, { dolor: 3, mareo: false }, true)).toEqual([]);
  });

  it("un problema por campo, con su ruta", () => {
    const issues = validateAnswers(fields, { dolor: 11, mareo: "no", comentario: "x".repeat(21), extra: 1 }, true);
    expect(issues.map((i) => i.path.join("."))).toEqual(["answers.extra", "answers.dolor", "answers.mareo", "answers.comentario"]);
  });

  it("escala con decimales no vale", () => {
    expect(validateAnswers(fields, { dolor: 2.5, mareo: true }, true)).toHaveLength(1);
  });

  it("si no completó el ejercicio, las respuestas son opcionales", () => {
    expect(validateAnswers(fields, {}, false)).toEqual([]);
    expect(validateAnswers(fields, {}, true)).toHaveLength(2);
  });

  it("sin feedback configurado se usan dolor y dificultad", () => {
    expect(effectiveFeedbackFields([])).toBe(DEFAULT_FEEDBACK_FIELDS);
    expect(DEFAULT_FEEDBACK_FIELDS.map((f) => f.key)).toEqual(["dolor", "dificultad"]);
  });
});
