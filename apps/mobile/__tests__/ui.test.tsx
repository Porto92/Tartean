import { StyleSheet } from "react-native";
import { fireEvent, screen } from "@testing-library/react-native";
import { Button, Chip, ExerciseCard, FeedbackScale } from "../src/ui";
import { buildTheme } from "../src/theme";
import { renderThemed } from "../test-support/render";

const theme = buildTheme("light");

describe("Button", () => {
  it("es un botón accesible y llama a onPress", async () => {
    const onPress = jest.fn();
    await renderThemed(<Button title="Empezar ejercicio" onPress={onPress} />);
    const btn = screen.getByRole("button", { name: "Empezar ejercicio" });
    await fireEvent.press(btn);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("deshabilitado no actúa y lo anuncia", async () => {
    const onPress = jest.fn();
    await renderThemed(<Button title="Continuar" disabled onPress={onPress} />);
    const btn = screen.getByRole("button", { name: "Continuar" });
    expect(btn.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(btn);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("en carga se anuncia ocupado y no se puede pulsar", async () => {
    const onPress = jest.fn();
    await renderThemed(<Button title="Crear mi cuenta" loading onPress={onPress} />);
    const btn = screen.getByRole("button", { name: "Crear mi cuenta" });
    expect(btn.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
  });

  it("respeta el objetivo táctil mínimo", async () => {
    await renderThemed(<Button title="Hola" />);
    const style = StyleSheet.flatten(screen.getByRole("button").props.style);
    expect((style as { minHeight: number }).minHeight).toBeGreaterThanOrEqual(44);
  });
});

describe("Chip", () => {
  it("anuncia si está seleccionado y es pulsable", async () => {
    const onPress = jest.fn();
    await renderThemed(<Chip label="Hombro" selected onPress={onPress} />);
    const chip = screen.getByRole("button", { name: "Hombro" });
    expect(chip.props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
  });

  it("sin seleccionar, selected es false", async () => {
    await renderThemed(<Chip label="Rodilla" />);
    expect(screen.getByRole("button", { name: "Rodilla" }).props.accessibilityState).toMatchObject({ selected: false });
  });
});

describe("ExerciseCard", () => {
  const props = { title: "Elevaciones laterales", zone: "Hombro", duration: "8 min", dose: "3 × 12", materials: ["Banda elástica"] };

  it("muestra los datos y un botón de empezar con nombre", async () => {
    const onStart = jest.fn();
    await renderThemed(<ExerciseCard {...props} onStart={onStart} />);
    expect(screen.getByText("Elevaciones laterales")).toBeTruthy();
    expect(screen.getByText("8 min · 3 × 12")).toBeTruthy();
    expect(screen.getByText("Banda elástica")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Empezar Elevaciones laterales" }));
    expect(onStart).toHaveBeenCalled();
  });

  it("completado sustituye el botón por la etiqueta Hecho", async () => {
    await renderThemed(<ExerciseCard {...props} completed />);
    expect(screen.getByText("Hecho")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("FeedbackScale", () => {
  it("es un grupo de radio con 0-10 y marca el valor", async () => {
    const onChange = jest.fn();
    await renderThemed(<FeedbackScale label="¿Cuánto dolor has sentido?" minLabel="Nada" maxLabel="Mucho" value={3} onChange={onChange} />);
    expect(screen.getByLabelText("¿Cuánto dolor has sentido?").props.accessibilityRole).toBe("radiogroup");
    expect(screen.getAllByRole("radio")).toHaveLength(11);
    expect(screen.getByRole("radio", { name: "3 de 10" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByRole("radio", { name: "4 de 10" }).props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByRole("radio", { name: "0 de 10, Nada" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "7 de 10" }));
    expect(onChange).toHaveBeenCalledWith(7);
  });

  it("cada opción cumple el objetivo táctil", async () => {
    await renderThemed(<FeedbackScale />);
    for (const r of screen.getAllByRole("radio")) {
      const s = StyleSheet.flatten(r.props.style) as { minHeight: number; minWidth: number };
      expect(s.minHeight).toBeGreaterThanOrEqual(44);
      expect(s.minWidth).toBeGreaterThanOrEqual(44);
    }
  });
});

describe("tema", () => {
  it("lee los tokens por esquema", () => {
    expect(buildTheme("light").colors["surface-100"]).toBe("#fbf6f9");
    expect(buildTheme("dark").colors["surface-100"]).toBe("#1e1620");
    expect(theme.space[4]).toBe(16);
    expect(theme.radius.pill).toBe(999);
  });

  it("el interlineado sigue la escala de fuente del sistema con tope", () => {
    expect(buildTheme("light", 1).text("body").lineHeight).toBe(22);
    expect(buildTheme("light", 1.5).text("body").lineHeight).toBe(33);
    expect(buildTheme("light", 3).text("body").lineHeight).toBe(44); // tope 2x
    expect(buildTheme("light", 3).text("display").maxFontSizeMultiplier).toBeLessThan(2);
  });

  it("usa las fuentes de marca", () => {
    expect(theme.text("title-md").fontFamily).toBe("PlayfairDisplay_500Medium");
    expect(theme.text("body").fontFamily).toBe("DMSans_400Regular");
  });

  it("convierte la sombra CSS", () => {
    expect(theme.shadow.soft).toMatchObject({ shadowOffset: { width: 0, height: 8 }, shadowRadius: 12 });
  });
});
