import { forwardRef, type ElementRef } from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import { useTheme } from "../theme";
import { Text } from "./Text";

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string | null;
  hint?: string;
}

/** Campo de formulario con etiqueta visible, borde de 3:1 y error en texto (no solo en color). */
export const TextField = forwardRef<ElementRef<typeof TextInput>, TextFieldProps>(function TextField({ label, error, hint, style, ...rest }, ref) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={{ gap: theme.space[2] }}>
      <Text variant="label">{label}</Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={hint}
        placeholderTextColor={c["ink-muted"]}
        allowFontScaling
        maxFontSizeMultiplier={theme.text("body").maxFontSizeMultiplier}
        {...rest}
        style={[
          theme.text("body-lg"),
          {
            minHeight: theme.size.touchLg,
            paddingHorizontal: theme.space[4],
            paddingVertical: theme.space[2],
            borderRadius: theme.radius.sm,
            borderWidth: error ? 2 : 1,
            borderColor: error ? c.danger : c["line-strong"],
            backgroundColor: c["surface-raised"],
            color: c.ink,
          },
          style,
        ]}
      />
      {hint && !error ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
});
