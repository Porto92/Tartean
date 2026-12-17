import { useCallback, useEffect, useState } from "react";
import { applyTheme, initialTheme, saveTheme, type Theme } from "./theme";

export function useTheme(): { theme: Theme; toggle: () => void } {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => applyTheme(theme), [theme]);
  const toggle = useCallback(() => {
    setTheme((t) => {
      const next = t === "light" ? "dark" : "light";
      saveTheme(next);
      return next;
    });
  }, []);
  return { theme, toggle };
}
