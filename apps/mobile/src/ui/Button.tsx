import { ActivityIndicator, Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "../theme";
import { Text } from "./Text";

export interface ButtonProps extends Omit<PressableProps, "children" | "style"> {
  title: string;
  /** primary: la acción principal de la pantalla, una sola vez. secondary: alternativas. ghost: acciones terciarias. */
  variant?: "primary" | "secondary" | "ghost";
  size?: "md" | "lg";
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({ title, variant = "primary", size = "md", loading = false, disabled, onPress, style, accessibilityLabel, ...rest }: ButtonProps) {
  const theme = useTheme();
  const c = theme.colors;
  const isDisabled = Boolean(disabled) || loading;
  const palette = {
    primary: { bg: c["orchid-strong"], fg: c["on-orchid"], border: "transparent", pressed: c.orchid },
    secondary: { bg: c["surface-raised"], fg: c.ink, border: c["line-strong"], pressed: c["surface-200"] },
    ghost: { bg: "transparent", fg: c["orchid-strong"], border: "transparent", pressed: c["orchid-soft"] },
  }[variant];
  return (
    <Pressable
      {...rest}
      onPress={isDisabled ? undefined : onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        {
          minHeight: size === "lg" ? theme.size.touchLg : theme.size.touch,
          paddingHorizontal: size === "lg" ? theme.space[8] : theme.space[6],
          paddingVertical: theme.space[2],
          borderRadius: theme.radius.pill,
          borderWidth: 1,
          borderColor: palette.border,
          backgroundColor: pressed && !isDisabled ? palette.pressed : palette.bg,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: theme.space[2],
          opacity: isDisabled ? 0.5 : 1,
        },
        variant === "primary" && !isDisabled ? theme.shadow.soft : null,
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={palette.fg} /> : null}
      <Text variant="label" style={{ color: palette.fg, textAlign: "center", flexShrink: 1 }}>
        {title}
      </Text>
    </Pressable>
  );
}
