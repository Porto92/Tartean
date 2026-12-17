import { useRouter } from "expo-router";
import { View } from "react-native";
import { useActivation } from "../src/activation/ActivationProvider";
import { Button, Heading, Notice, Screen, Text } from "../src/ui";
import { useTheme } from "../src/theme";

export default function Done() {
  const router = useRouter();
  const theme = useTheme();
  const { email } = useActivation();
  return (
    <Screen footer={<Button title="Iniciar sesión" size="lg" onPress={() => router.replace({ pathname: "/iniciar-sesion", params: email ? { email } : {} })} />}>
      <View style={{ gap: theme.space[3], paddingTop: theme.space[12] }}>
        <Heading variant="display">Tu cuenta está lista</Heading>
        <Text variant="body-lg" tone="muted">
          Ya puedes entrar con tu email y la contraseña que acabas de crear.
        </Text>
      </View>
      <Notice kind="info">Cuando tu fisioterapeuta te prepare los ejercicios, los verás en la pantalla Hoy.</Notice>
    </Screen>
  );
}
