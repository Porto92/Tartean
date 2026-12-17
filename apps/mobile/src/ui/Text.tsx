import { Text as RNText, type TextProps as RNTextProps } from "react-native";
import { useTheme, type TextStyleName } from "../theme";

export interface TextProps extends RNTextProps {
  variant?: TextStyleName;
  tone?: "ink" | "muted" | "danger" | "success" | "link";
}

/** Texto con los estilos del sistema de diseño; respeta la escala de fuente del sistema. */
export function Text({ variant = "body", tone = "ink", style, ...rest }: TextProps) {
  const theme = useTheme();
  const color = { ink: theme.colors.ink, muted: theme.colors["ink-muted"], danger: theme.colors.danger, success: theme.colors.success, link: theme.colors["orchid-strong"] }[tone];
  return <RNText {...rest} style={[theme.text(variant), { color }, style]} />;
}

/** Título de pantalla: lo anuncian los lectores de pantalla como encabezado. */
export function Heading({ variant = "title-lg", ...rest }: TextProps) {
  return <Text accessibilityRole="header" variant={variant} {...rest} />;
}
