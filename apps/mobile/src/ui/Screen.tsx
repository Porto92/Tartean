import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme";

/** Pantalla con fondo surface-100, margen de `space-4`, desplazable (la letra grande no se corta) y que sortea el teclado. */
export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: theme.colors["surface-100"] }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + theme.space[8],
          paddingHorizontal: theme.space[4],
          paddingBottom: theme.space[8],
          gap: theme.space[6],
        }}
      >
        {children}
      </ScrollView>
      {footer ? (
        <View style={{ paddingHorizontal: theme.space[4], paddingTop: theme.space[3], paddingBottom: insets.bottom + theme.space[4], gap: theme.space[2], backgroundColor: theme.colors["surface-100"] }}>
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
