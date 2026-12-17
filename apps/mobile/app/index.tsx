import { Redirect, useRouter } from "expo-router";
import { View } from "react-native";
import { useAuth } from "../src/auth/AuthProvider";
import { Button, Heading, Logo, Screen, Text } from "../src/ui";
import { useTheme } from "../src/theme";

/** Bienvenida. Si ya hay sesión, directo a Hoy. */
export default function Welcome() {
  const router = useRouter();
  const theme = useTheme();
  const { session } = useAuth();
  if (session) return <Redirect href="/hoy" />;
  return (
    <Screen
      footer={
        <>
          <Button title="Tengo una invitación" size="lg" onPress={() => router.push("/invitacion")} />
          <Button title="Ya tengo cuenta" variant="ghost" onPress={() => router.push("/iniciar-sesion")} />
        </>
      }
    >
      <View style={{ gap: theme.space[8], paddingTop: theme.space[12] }}>
        <Logo />
        <View style={{ gap: theme.space[3] }}>
          <Heading variant="display">Tu recuperación, entre sesión y sesión</Heading>
          <Text variant="body-lg" tone="muted">
            Aquí encontrarás los ejercicios que tu fisioterapeuta ha preparado para ti, a tu ritmo.
          </Text>
        </View>
      </View>
    </Screen>
  );
}
