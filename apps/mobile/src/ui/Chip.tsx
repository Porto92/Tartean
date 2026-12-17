import { Pressable, type PressableProps } from "react-native";
import { useTheme } from "../theme";
import { Text } from "./Text";

export interface ChipProps extends Omit<PressableProps, "children" | "style"> {
  label: string;
  selected?: boolean;
}

/** Píldora seleccionable para filtrar o marcar opciones. Se anuncia como seleccionada, no solo por color. */
export function Chip({ label, selected = false, disabled, accessibilityLabel, ...rest }: ChipProps) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled: Boolean(disabled) }}
      style={{
        minHeight: theme.size.touch,
        paddingHorizontal: theme.space[4],
        paddingVertical: theme.space[2],
        borderRadius: theme.radius.pill,
        borderWidth: 1,
        borderColor: selected ? c["orchid-strong"] : c["line-strong"],
        backgroundColor: selected ? c["orchid-strong"] : c["surface-raised"],
        justifyContent: "center",
        alignItems: "center",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text variant="label" style={{ color: selected ? c["on-orchid"] : c.ink }}>
        {label}
      </Text>
    </Pressable>
  );
}
