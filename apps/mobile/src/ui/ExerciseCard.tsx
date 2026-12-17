import { Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "../theme";
import { Text } from "./Text";

export interface ExerciseCardProps {
  title: string;
  /** Zona corporal, p. ej. "Hombro" */
  zone?: string;
  /** p. ej. "8 min" */
  duration?: string;
  /** p. ej. "3 × 12" */
  dose?: string;
  /** Material necesario, de un catálogo común */
  materials?: string[];
  tone?: "mauve" | "peach" | "light";
  completed?: boolean;
  onStart?: () => void;
}

/** Tarjeta de un ejercicio del plan de hoy. El material se muestra siempre, para que el paciente lo prepare. */
export function ExerciseCard({ title, zone, duration, dose, materials = [], tone = "mauve", completed = false, onStart }: ExerciseCardProps) {
  const theme = useTheme();
  const c = theme.colors;
  const { bg, fg } = {
    mauve: { bg: c.mauve, fg: c["on-mauve"] },
    peach: { bg: c.peach, fg: c["on-peach"] },
    light: { bg: c["surface-raised"], fg: c.ink },
  }[tone];
  const meta = [duration, dose].filter(Boolean).join(" · ");
  const summary = [title, zone, duration, dose, materials.length ? `Material: ${materials.join(", ")}` : "Sin material", completed ? "Hecho" : null]
    .filter(Boolean)
    .join(". ");
  return (
    <View
      accessible={completed || !onStart}
      accessibilityLabel={completed || !onStart ? summary : undefined}
      style={[
        {
          flexDirection: "row",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: theme.space[4],
          padding: theme.space[6],
          borderRadius: theme.radius.lg,
          backgroundColor: bg,
        },
        theme.shadow.soft,
      ]}
    >
      <View style={{ flex: 1, gap: theme.space[2] }}>
        {zone ? (
          <Text variant="caption" style={{ color: fg, textTransform: "uppercase" }}>
            {zone}
          </Text>
        ) : null}
        <Text variant="title-md" accessibilityRole="header" style={{ color: fg }}>
          {title}
        </Text>
        {meta ? (
          <Text variant="label" style={{ color: fg }}>
            {meta}
          </Text>
        ) : null}
        {materials.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.space[2], marginTop: theme.space[1] }}>
            {materials.map((m) => (
              <View
                key={m}
                style={{ borderWidth: 1, borderColor: fg, borderRadius: theme.radius.pill, paddingVertical: theme.space[1], paddingHorizontal: theme.space[3] }}
              >
                <Text variant="caption" style={{ color: fg }}>
                  {m}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      {completed ? (
        <View style={{ backgroundColor: c["surface-raised"], borderRadius: theme.radius.pill, paddingVertical: theme.space[2], paddingHorizontal: theme.space[4] }}>
          <Text variant="label" tone="success">
            Hecho
          </Text>
        </View>
      ) : (
        <Pressable
          onPress={onStart}
          accessibilityRole="button"
          accessibilityLabel={`Empezar ${title}`}
          style={[
            {
              width: theme.size.iconButton,
              height: theme.size.iconButton,
              borderRadius: theme.radius.pill,
              backgroundColor: c["surface-raised"],
              alignItems: "center",
              justifyContent: "center",
            },
            theme.shadow.float,
          ]}
        >
          <Svg width={theme.space[6]} height={theme.space[6]} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
            <Path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" fill={c["orchid-strong"]} />
          </Svg>
        </Pressable>
      )}
    </View>
  );
}
