// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? cssFiles(p) : p.endsWith(".css") ? [p] : [];
  });
}

describe("CSS solo con tokens", () => {
  const files = cssFiles(root);
  it("hay hojas de estilo que revisar", () => expect(files.length).toBeGreaterThan(0));

  for (const file of files) {
    const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const name = file.slice(root.length);
    it(`${name}: sin colores literales`, () => {
      expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css).not.toMatch(/\b(rgb|rgba|hsl|hsla)\(/);
    });
    it(`${name}: sin font-family literal`, () => {
      const bad = [...css.matchAll(/font-family\s*:\s*([^;}]+)/g)].filter((m) => !/^\s*var\(--font-(sans|serif)\)\s*$/.test(m[1]!));
      expect(bad.map((m) => m[0])).toEqual([]);
    });
    it(`${name}: sin radios en px`, () => {
      const bad = [...css.matchAll(/border-radius\s*:\s*([^;}]+)/g)].filter((m) => /\d+px/.test(m[1]!));
      expect(bad.map((m) => m[0])).toEqual([]);
    });
  }
});
