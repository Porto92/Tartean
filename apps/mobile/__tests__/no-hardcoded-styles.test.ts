import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, sep } from "node:path";

const root = join(__dirname, "..");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|jsx?)$/.test(f) ? [p] : [];
  });

// El tema es el único sitio donde viven valores; logo-xml.ts es un asset generado.
// Normalizamos a "/" para que la exclusión funcione también con rutas de Windows (src\theme\...).
const files = [...walk(join(root, "app")), ...walk(join(root, "src"))].filter((f) => {
  const p = f.split(sep).join("/");
  return !p.includes("/src/theme/") && !p.endsWith("logo-xml.ts");
});

describe("sin estilos escritos a mano", () => {
  it.each(files.map((f) => [f.slice(root.length + 1), f]))("%s", (_n, f) => {
    const code = readFileSync(f as string, "utf8");
    expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/); // colores hex
    expect(code).not.toMatch(/\brgba?\(/);
    expect(code).not.toMatch(/fontSize:\s*\d/);
    expect(code).not.toMatch(/fontFamily:\s*["']/);
    expect(code).not.toMatch(/borderRadius:\s*\d/);
  });
});
