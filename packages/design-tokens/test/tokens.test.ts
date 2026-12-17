import { describe, expect, it } from "vitest";
// @ts-expect-error: el módulo generado no tiene tipos hasta que se construye
import { tokens } from "../dist/index.js";

function luminance(hex: string): number {
  const c = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const f = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

// Pares de texto/fondo que el sistema de diseño promete legibles (AA, 4,5:1)
const pairs: Array<[string, string]> = [
  ["ink", "surface-100"],
  ["ink", "surface-200"],
  ["ink", "surface-raised"],
  ["ink-muted", "surface-100"],
  ["ink-muted", "surface-200"],
  ["ink-muted", "surface-raised"],
  ["on-orchid", "orchid-strong"],
  ["on-peach", "peach"],
  ["on-mauve", "mauve"],
];

describe("design tokens", () => {
  for (const theme of tokens.themes as string[]) {
    for (const [fg, bg] of pairs) {
      it(`${fg} sobre ${bg} cumple 4,5:1 en ${theme}`, () => {
        const c = tokens.colors[theme];
        expect(contrast(c[fg], c[bg])).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
