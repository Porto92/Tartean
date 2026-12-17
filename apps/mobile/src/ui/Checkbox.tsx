import { Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "../theme";
import { Text } from "./Text";

export interface CheckboxProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Checkbox({ label, checked, onChange }: CheckboxProps) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      style={{ minHeight: theme.size.touch, flexDirection: "row", alignItems: "flex-start", gap: theme.space[3], paddingVertical: theme.space[2] }}
    >
      <View
        style={{
          width: theme.size.touch / 2 + theme.space[1],
          height: theme.size.touch / 2 + theme.space[1],
          borderRadius: theme.radius.sm / 2,
          borderWidth: 2,
          borderColor: checked ? c["orchid-strong"] : c["line-strong"],
          backgroundColor: checked ? c["orchid-strong"] : c["surface-raised"],
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked ? (
          <Svg width={theme.space[4]} height={theme.space[4]} viewBox="0 0 24 24">
            <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={c["on-orchid"]} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        ) : null}
      </View>
      <Text variant="body" style={{ flex: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}
