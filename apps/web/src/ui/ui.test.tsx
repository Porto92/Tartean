import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button, Chip, ExerciseCard, FeedbackScale } from ".";

describe("Button", () => {
  it("es un botón con variante principal por defecto", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Empezar ejercicio</Button>);
    const btn = screen.getByRole("button", { name: "Empezar ejercicio" });
    expect(btn).toHaveClass("tt-btn-primary", "tt-btn-md");
    await userEvent.click(btn);
    expect(onClick).toHaveBeenCalledOnce();
  });
  it("admite variante y tamaño, y no se activa deshabilitado", async () => {
    const onClick = vi.fn();
    render(<Button variant="secondary" size="lg" disabled onClick={onClick}>Ver instrucciones</Button>);
    const btn = screen.getByRole("button", { name: "Ver instrucciones" });
    expect(btn).toHaveClass("tt-btn-secondary", "tt-btn-lg");
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("Chip", () => {
  it("anuncia el estado con aria-pressed", () => {
    const { rerender } = render(<Chip>Hombro</Chip>);
    expect(screen.getByRole("button", { name: "Hombro", pressed: false })).toBeInTheDocument();
    rerender(<Chip selected>Hombro</Chip>);
    const chip = screen.getByRole("button", { name: "Hombro", pressed: true });
    expect(chip).toHaveClass("tt-chip-selected");
  });
});

describe("ExerciseCard", () => {
  it("muestra zona, título, dosis y material, y permite empezar", async () => {
    const onStart = vi.fn();
    render(<ExerciseCard title="Rotación externa" zone="Hombro" duration="8 min" dose="3 × 12" materials={["Banda elástica"]} onStart={onStart} />);
    expect(screen.getByRole("heading", { name: "Rotación externa" })).toBeInTheDocument();
    expect(screen.getByText("3 × 12")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Material" })).toHaveTextContent("Banda elástica");
    await userEvent.click(screen.getByRole("button", { name: "Empezar Rotación externa" }));
    expect(onStart).toHaveBeenCalledOnce();
  });
  it("completado sustituye el botón por la etiqueta Hecho", () => {
    render(<ExerciseCard title="Puente" completed />);
    expect(screen.getByText("Hecho")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("FeedbackScale", () => {
  it("es un radiogroup con 11 opciones de 0 a 10", () => {
    render(<FeedbackScale />);
    const group = screen.getByRole("radiogroup", { name: "¿Cuánto dolor has sentido?" });
    expect(group).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(11);
  });
  it("marca la opción elegida y avisa del cambio", async () => {
    const onChange = vi.fn();
    render(<FeedbackScale value={null} onChange={onChange} />);
    await userEvent.click(screen.getByRole("radio", { name: "4" }));
    expect(onChange).toHaveBeenCalledWith(4);
  });
  it("sin control externo guarda su propio estado", async () => {
    render(<FeedbackScale />);
    await userEvent.click(screen.getByRole("radio", { name: "7" }));
    expect(screen.getByRole("radio", { name: "7" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "3" })).not.toBeChecked();
  });
  it("se maneja con flechas", async () => {
    render(<FeedbackScale />);
    await userEvent.click(screen.getByRole("radio", { name: "5" }));
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "6" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "6" })).toHaveFocus();
  });
});
