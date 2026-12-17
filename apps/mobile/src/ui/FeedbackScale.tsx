import { Pressable, View } from "react-native";
import { useTheme } from "../theme";
import { Text } from "./Text";

export interface FeedbackScaleProps {
  /** Pregunta, en tono cercano: "¿Cuánto dolor has sentido?" */
  label?: string;
  min?: number;
  max?: number;
  minLabel?: string;
  maxLabel?: string;
  value?: number | null;
  onChange?: (value: number) => void;
}

/** Escala numérica en píldoras (0-10 por defecto). Se comporta como un grupo de radio accesible. */
export function FeedbackScale({ label, min = 0, max = 10, minLabel, maxLabel, value = null, onChange }: FeedbackScaleProps) {
  const theme = useTheme();
  const c = theme.colors;
  const steps = Array.from({ length: Math.max(max - min + 1, 0) }, (_, i) => min + i);
  const endLabel = (n: number) => (n === min && minLabel ? `, ${minLabel}` : n === max && maxLabel ? `, ${maxLabel}` : "");
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}>
      {label ? (
        <Text variant="title-sm" style={{ marginBottom: theme.space[4] }}>
          {label}
        </Text>
      ) : null}
      {/* Con letra grande o pantalla estrecha las píldoras pasan a otra línea en vez de salirse. */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.space[1] }}>
        {steps.map((n) => {
          const on = n === value;
          return (
            <Pressable
              key={n}
              onPress={() => onChange?.(n)}
              accessibilityRole="radio"
              accessibilityLabel={`${n} de ${max}${endLabel(n)}`}
              accessibilityState={{ checked: on, selected: on }}
              style={{
                flexGrow: 1,
                minWidth: theme.size.touch,
                minHeight: theme.size.touch,
                borderRadius: theme.radius.pill,
                borderWidth: 1,
                borderColor: on ? c["orchid-strong"] : c["line-strong"],
                backgroundColor: on ? c["orchid-strong"] : c["surface-raised"],
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text variant="label" style={{ color: on ? c["on-orchid"] : c.ink }}>
                {n}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {minLabel || maxLabel ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: theme.space[2], gap: theme.space[4] }}>
          <Text variant="caption" tone="muted" style={{ flexShrink: 1 }}>
            {minLabel}
          </Text>
          <Text variant="caption" tone="muted" style={{ flexShrink: 1, textAlign: "right" }}>
            {maxLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
