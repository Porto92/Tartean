import type { ButtonHTMLAttributes } from "react";
import { cx } from "./cx";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary: la acción principal de la pantalla, una sola vez. secondary: alternativas. ghost: acciones terciarias. */
  variant?: "primary" | "secondary" | "ghost";
  size?: "md" | "lg";
}

export function Button({ variant = "primary", size = "md", className, children, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} className={cx("tt-btn", `tt-btn-${variant}`, `tt-btn-${size}`, className)}>
      {children}
    </button>
  );
}
