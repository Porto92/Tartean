import { View } from "react-native";
import { useTheme } from "../theme";
import { Text } from "./Text";

/** Aviso con texto: "error" para fallos, "borrador" para contenido provisional, "info" para el resto. */
export function Notice({ kind = "info", title, children }: { kind?: "error" | "borrador" | "info"; title?: string; children: string }) {
  const theme = useTheme();
  const c = theme.colors;
  const bg = kind === "error" ? c["surface-raised"] : kind === "borrador" ? c["peach-soft"] : c["orchid-soft"];
  const border = kind === "error" ? c.danger : kind === "borrador" ? c.warning : c["orchid-strong"];
  return (
    <View
      accessible={kind === "error"}
      accessibilityRole={kind === "error" ? "alert" : undefined}
      accessibilityLiveRegion={kind === "error" ? "assertive" : undefined}
      style={{ backgroundColor: bg, borderRadius: theme.radius.md, borderWidth: 1, borderColor: border, padding: theme.space[4], gap: theme.space[1] }}
    >
      {title ? (
        <Text variant="label" style={{ color: kind === "error" ? c.danger : c.ink }}>
          {title}
        </Text>
      ) : null}
      <Text variant="body">{children}</Text>
    </View>
  );
}
