import type { ReactNode } from "react";
import { cx } from "./cx";

export interface ExerciseCardProps {
  title: string;
  /** Zona corporal, p. ej. "Hombro" */
  zone?: string;
  /** p. ej. "8 min" */
  duration?: string;
  /** p. ej. "3 × 12" */
  dose?: string;
  /** Material necesario, de un catálogo común */
  materials?: string[];
  tone?: "mauve" | "peach" | "light";
  completed?: boolean;
  onStart?: () => void;
  /** Texto accesible del botón de acción; por defecto "Empezar <título>". */
  actionLabel?: string;
  /** Icono del botón de acción; por defecto, el de reproducir. */
  actionIcon?: ReactNode;
}

export function ExerciseCard({ title, zone, duration, dose, materials, tone = "mauve", completed = false, onStart, actionLabel, actionIcon }: ExerciseCardProps) {
  return (
    <article className={cx("tt-card", `tt-card-${tone}`, completed && "tt-card-done")}>
      <div className="tt-card-body">
        {zone ? <p className="tt-card-zone">{zone}</p> : null}
        <h3 className="tt-card-title">{title}</h3>
        {duration || dose ? (
          <p className="tt-card-meta">
            {duration ? <span>{duration}</span> : null}
            {dose ? <span>{dose}</span> : null}
          </p>
        ) : null}
        {materials && materials.length > 0 ? (
          <ul className="tt-card-materials" aria-label="Material">
            {materials.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {completed ? (
        <p className="tt-card-status">Hecho</p>
      ) : (
        <button type="button" className="tt-card-play" onClick={onStart} aria-label={actionLabel ?? `Empezar ${title}`}>
          {actionIcon ?? (
          <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden="true">
            <path
              d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"
              fill="currentColor"
            />
          </svg>
          )}
        </button>
      )}
    </article>
  );
}
