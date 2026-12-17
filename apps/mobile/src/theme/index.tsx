import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useColorScheme, useWindowDimensions, type TextStyle, type ViewStyle } from "react-native";
import { tokens, type ColorToken, type ThemeId } from "@tartean/design-tokens";

export type SpaceStep = 1 | 2 | 3 | 4 | 6 | 8 | 12;
export type RadiusStep = "sm" | "md" | "lg" | "pill";
export type TextStyleName = "display" | "title-lg" | "title-md" | "title-sm" | "body-lg" | "body" | "label" | "caption";

/** "24px" -> 24 */
const px = (v: string): number => Number.parseFloat(v);

/** Nombres de las fuentes cargadas con expo-font (ver fonts.ts). */
const FONT_BY_WEIGHT: Record<string, Record<number, string>> = {
  serif: { 500: "PlayfairDisplay_500Medium" },
  sans: { 400: "DMSans_400Regular", 500: "DMSans_500Medium", 600: "DMSans_600SemiBold" },
};

function fontFor(family: string, weight: number): string {
  const set = FONT_BY_WEIGHT[family] ?? FONT_BY_WEIGHT.sans!;
  return set[weight] ?? Object.values(set)[0]!;
}

/** Convierte "0 8px 24px rgba(r, g, b, a)" (CSS) en las propiedades de sombra de React Native. */
export function parseShadow(css: string): ViewStyle {
  const m = /^(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px\s+rgba?\(([^)]+)\)$/.exec(css.replace(/^0\s+/, "0px ").trim());
  if (!m) return {};
  const [r, g, b, a = "1"] = m[4]!.split(",").map((s) => s.trim());
  return {
    shadowColor: `rgb(${r}, ${g}, ${b})`,
    shadowOpacity: Number(a),
    shadowOffset: { width: Number(m[1]), height: Number(m[2]) },
    shadowRadius: Number(m[3]) / 2,
    elevation: Math.round(Number(m[3]) / 4),
  };
}

/**
 * Medidas de componentes que no son tokens de espacio: salen de las reglas del sistema de
 * diseño (objetivos táctiles de 44 px) y viven aquí, en un único sitio.
 */
const size = {
  touch: 44,
  touchLg: 52,
  iconButton: 52,
  focusRing: 2,
  logoWidth: 220,
} as const;

/** Tope de escala de texto: respeta Dynamic Type sin romper el diseño. */
const MAX_FONT_SCALE = { display: 1.3, title: 1.5, text: 2 } as const;

export interface Theme {
  scheme: ThemeId;
  colors: Record<ColorToken, string>;
  space: Record<SpaceStep, number>;
  radius: Record<RadiusStep, number>;
  size: typeof size;
  shadow: { soft: ViewStyle; float: ViewStyle };
  fontScale: number;
  /** Estilo de texto del sistema de diseño, con interlineado ajustado a la escala del sistema. */
  text: (name: TextStyleName) => TextStyle & { maxFontSizeMultiplier: number };
}

export function buildTheme(scheme: ThemeId, fontScale = 1): Theme {
  const space = Object.fromEntries(
    Object.entries(tokens.spacing).map(([k, v]) => [Number(k.replace("space-", "")), px(v)]),
  ) as Record<SpaceStep, number>;
  const radius = Object.fromEntries(
    Object.entries(tokens.radius).map(([k, v]) => [k.replace("radius-", ""), px(v)]),
  ) as Record<RadiusStep, number>;
  return {
    scheme,
    colors: tokens.colors[scheme],
    space,
    radius,
    size,
    shadow: {
      soft: parseShadow(tokens.shadows[scheme]["shadow-soft"] ?? ""),
      float: parseShadow(tokens.shadows[scheme]["shadow-float"] ?? ""),
    },
    fontScale,
    text: (name) => {
      const s = tokens.typeStyles[name];
      if (!s) throw new Error(`Estilo de texto inexistente: ${name}`);
      const cap = name === "display" ? MAX_FONT_SCALE.display : name.startsWith("title") ? MAX_FONT_SCALE.title : MAX_FONT_SCALE.text;
      const fontSize = px(s.fontSize);
      // El interlineado no escala solo con la fuente: lo escalamos con el mismo tope para no recortar líneas.
      const applied = Math.min(Math.max(fontScale, 1), cap);
      return {
        fontFamily: fontFor(s.fontFamily, s.fontWeight),
        fontSize,
        lineHeight: Math.round(px(s.lineHeight) * applied),
        ...(s.letterSpacing ? { letterSpacing: Number.parseFloat(s.letterSpacing) * fontSize } : {}),
        maxFontSizeMultiplier: cap,
      };
    },
  };
}

const ThemeContext = createContext<Theme | null>(null);

/** Lee el esquema de color y la escala de texto del sistema y expone los tokens. */
export function ThemeProvider({ children, scheme }: { children: ReactNode; scheme?: ThemeId }) {
  const system = useColorScheme();
  const { fontScale } = useWindowDimensions();
  const id: ThemeId = scheme ?? (system === "dark" ? "dark" : "light");
  const theme = useMemo(() => buildTheme(id, fontScale), [id, fontScale]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(ThemeContext);
  if (!t) throw new Error("useTheme debe usarse dentro de <ThemeProvider>");
  return t;
}
