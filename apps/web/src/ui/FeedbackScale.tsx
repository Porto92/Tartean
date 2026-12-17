import { useId, useRef, useState, type KeyboardEvent } from "react";
import { cx } from "./cx";

export interface FeedbackScaleProps {
  label?: string;
  min?: number;
  max?: number;
  minLabel?: string;
  maxLabel?: string;
  value?: number | null;
  onChange?: (value: number) => void;
}

/** Escala numérica en píldoras. Grupo de radio accesible: flechas para moverse, un solo tabulador. */
export function FeedbackScale({
  label = "¿Cuánto dolor has sentido?",
  min = 0,
  max = 10,
  minLabel = "Nada",
  maxLabel = "Máximo",
  value,
  onChange,
}: FeedbackScaleProps) {
  const [inner, setInner] = useState<number | null>(value ?? null);
  const controlled = value !== undefined && onChange !== undefined;
  const current = controlled ? value : inner;
  const labelId = useId();
  const row = useRef<HTMLDivElement>(null);

  const numbers: number[] = [];
  for (let n = min; n <= max; n++) numbers.push(n);

  function pick(n: number) {
    setInner(n);
    onChange?.(n);
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, n: number) {
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = Math.min(max, n + 1);
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = Math.max(min, n - 1);
    if (e.key === "Home") next = min;
    if (e.key === "End") next = max;
    if (next === null) return;
    e.preventDefault();
    pick(next);
    row.current?.querySelector<HTMLButtonElement>(`[data-n="${next}"]`)?.focus();
  }

  // Si no hay valor, el tabulador entra por el primero.
  const tabbable = current ?? min;

  return (
    <fieldset className="tt-scale">
      <legend className="tt-scale-label" id={labelId}>
        {label}
      </legend>
      <div className="tt-scale-row" role="radiogroup" aria-labelledby={labelId} ref={row}>
        {numbers.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={current === n}
            data-n={n}
            tabIndex={n === tabbable ? 0 : -1}
            className={cx("tt-scale-dot", current === n && "tt-scale-on")}
            onClick={() => pick(n)}
            onKeyDown={(e) => onKeyDown(e, n)}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="tt-scale-ends" aria-hidden="true">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </fieldset>
  );
}
