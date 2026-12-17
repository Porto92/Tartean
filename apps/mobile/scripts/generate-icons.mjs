// Genera los PNG del icono y la pantalla de carga, y el módulo TS del logo, a partir de los
// SVG de @tartean/design-tokens. Se ejecuta a mano (`npm run icons -w @tartean/mobile`) y el
// resultado se versiona: así el empaquetado no depende de sharp.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = dirname(fileURLToPath(import.meta.url));
const assets = join(here, "../../../packages/design-tokens/assets");
const out = join(here, "../assets");
const read = (f) => readFileSync(join(assets, f));

// Icono de iOS y Android (legado): el SVG del paquete, 1024 × 1024.
await sharp(read("tartean-app-icon.svg"), { density: 300 }).resize(1024, 1024).png().toFile(join(out, "icon.png"));

// Primer plano del icono adaptativo de Android: el isotipo dentro de la zona segura (66 %), sin fondo.
// El color de fondo lo pone app.config.ts.
async function centered(file, box, canvas = 1024) {
  const glyph = await sharp(read(file), { density: 600 })
    .resize(box, box, { fit: "inside" })
    .png()
    .toBuffer();
  return sharp({ create: { width: canvas, height: canvas, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: glyph, gravity: "center" }])
    .png();
}
(await centered("tartean-isotipo.svg", 600)).toFile(join(out, "adaptive-icon.png"));
// Imagen de la pantalla de carga: el isotipo sobre transparente (el fondo lo pone el plugin de splash).
(await centered("tartean-isotipo.svg", 560)).toFile(join(out, "splash-icon.png"));

// Logos para la interfaz, como módulo TS (react-native-svg los pinta desde texto).
const esc = (f) => JSON.stringify(read(f).toString("utf8"));
writeFileSync(
  join(here, "../src/ui/logo-xml.ts"),
  `// Generado por scripts/generate-icons.mjs desde @tartean/design-tokens/assets. No editar a mano.\n` +
    `export const logoHorizontalXml = ${esc("tartean-logo-horizontal.svg")};\n` +
    `export const logoBlancoXml = ${esc("tartean-logo-blanco.svg")};\n` +
    `export const isotipoXml = ${esc("tartean-isotipo.svg")};\n`,
);
console.log("Iconos y logos generados");
