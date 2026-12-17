// Genera dist/tokens.css (web) y dist/index.js + index.d.ts (app y TypeScript)
// a partir de src/tokens.json, que es una copia del sistema de diseño de Tartean.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tokens = JSON.parse(readFileSync(join(root, "src/tokens.json"), "utf8"));
const themes = tokens.color.themes.map((t) => t.id);
const first = themes[0];

const valueOf = (token, theme) =>
  typeof token.value === "string" ? token.value : token.value[theme] ?? token.value[first];

// Resuelve alias "{otro-token}" a su valor final, por tema
function resolveColor(name, theme, seen = new Set()) {
  if (seen.has(name)) throw new Error(`Alias circular en ${name}`);
  seen.add(name);
  const token = tokens.color.tokens.find((t) => t.name === name);
  if (!token) throw new Error(`Token de color inexistente: ${name}`);
  const v = valueOf(token, theme);
  const m = /^\{(.+)\}$/.exec(v);
  return m ? resolveColor(m[1], theme, seen) : v;
}

const colors = Object.fromEntries(
  themes.map((theme) => [
    theme,
    Object.fromEntries(tokens.color.tokens.map((t) => [t.name, resolveColor(t.name, theme)])),
  ]),
);
const list = (family) => Object.fromEntries((tokens[family]?.tokens ?? []).map((t) => [t.name, t.value]));
const shadows = Object.fromEntries(
  themes.map((theme) => [theme, Object.fromEntries((tokens.shadow?.tokens ?? []).map((t) => [t.name, valueOf(t, theme)]))]),
);
const typeStyles = Object.fromEntries(
  tokens.type.groups.flatMap((g) =>
    g.styles.map((s) => [
      s.name,
      {
        fontFamily: g.family,
        fontSize: s.fontSize,
        lineHeight: s.lineHeight,
        fontWeight: s.fontWeight,
        ...(s.letterSpacing ? { letterSpacing: s.letterSpacing } : {}),
      },
    ]),
  ),
);

// CSS
const css = [];
css.push(`/* Tartean — generado desde src/tokens.json. No editar a mano. */`);
for (const f of tokens.type.fonts) {
  css.push(
    `@font-face { font-family: "${f.family}"; src: url("../fonts/${f.file.split("/").pop()}") format("woff2"); font-weight: ${f.weight}; font-style: normal; font-display: swap; }`,
  );
}
themes.forEach((theme, i) => {
  const sel = i === 0 ? `:root, [data-theme="${theme}"]` : `[data-theme="${theme}"]`;
  const lines = Object.entries(colors[theme]).map(([k, v]) => `  --${k}: ${v};`);
  lines.push(...Object.entries(shadows[theme]).map(([k, v]) => `  --${k}: ${v};`));
  css.push(`${sel} {\n${lines.join("\n")}\n}`);
});
const shared = [
  ...Object.entries(list("spacing")).map(([k, v]) => `  --${k}: ${v};`),
  ...Object.entries(list("radius")).map(([k, v]) => `  --${k}: ${v};`),
  ...Object.entries(tokens.type.families).map(([k, v]) => `  --font-${k}: ${v};`),
];
css.push(`:root {\n${shared.join("\n")}\n}`);
for (const [name, s] of Object.entries(typeStyles)) {
  css.push(
    `.${name} { font-family: var(--font-${s.fontFamily}); font-size: ${s.fontSize}; line-height: ${s.lineHeight}; font-weight: ${s.fontWeight};${s.letterSpacing ? ` letter-spacing: ${s.letterSpacing};` : ""} }`,
  );
}

const data = {
  themes,
  colors,
  shadows,
  spacing: list("spacing"),
  radius: list("radius"),
  fontFamilies: tokens.type.families,
  typeStyles,
};

mkdirSync(join(root, "dist"), { recursive: true });
writeFileSync(join(root, "dist/tokens.css"), css.join("\n\n") + "\n");
writeFileSync(
  join(root, "dist/index.js"),
  `// Generado desde src/tokens.json. No editar a mano.\nexport const tokens = ${JSON.stringify(data, null, 2)};\nexport default tokens;\n`,
);
const colorKeys = tokens.color.tokens.map((t) => JSON.stringify(t.name)).join(" | ");
writeFileSync(
  join(root, "dist/index.d.ts"),
  `// Generado desde src/tokens.json. No editar a mano.
export type ThemeId = ${themes.map((t) => JSON.stringify(t)).join(" | ")};
export type ColorToken = ${colorKeys};
export interface TypeStyle { fontFamily: string; fontSize: string; lineHeight: string; fontWeight: number; letterSpacing?: string }
export interface Tokens {
  themes: ThemeId[];
  colors: Record<ThemeId, Record<ColorToken, string>>;
  shadows: Record<ThemeId, Record<string, string>>;
  spacing: Record<string, string>;
  radius: Record<string, string>;
  fontFamilies: Record<string, string>;
  typeStyles: Record<string, TypeStyle>;
}
export declare const tokens: Tokens;
export default tokens;
`,
);
console.log(`tokens: ${tokens.color.tokens.length} colores × ${themes.length} temas → dist/`);
