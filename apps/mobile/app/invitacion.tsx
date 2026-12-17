import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import { useActivation } from "../src/activation/ActivationProvider";
import { parseInvitationInput } from "../src/activation/invitation-link";
import { Button, Heading, Screen, Text, TextField } from "../src/ui";
import { useTheme } from "../src/theme";

/** Código de invitación: llega por enlace (tartean://invitacion?token=…) o se pega a mano. */
export default function Invitation() {
  const router = useRouter();
  const theme = useTheme();
  const { token: tokenParam } = useLocalSearchParams<{ token?: string }>();
  const activation = useActivation();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Si abre el enlace de la invitación, rellenamos el código y no tiene que copiar nada.
  useEffect(() => {
    if (!tokenParam) return;
    const token = parseInvitationInput(`?token=${encodeURIComponent(tokenParam)}`);
    if (token) {
      setValue(token);
      setError(null);
    } else {
      setError("El enlace que has abierto no está completo. Pega el código que te enviaron.");
    }
  }, [tokenParam]);

  const next = () => {
    const token = parseInvitationInput(value);
    if (!token) {
      setError("No reconocemos este código. Pega el enlace o el código tal como te lo enviaron.");
      return;
    }
    activation.setToken(token);
    router.push("/contrasena");
  };

  return (
    <Screen footer={<Button title="Continuar" size="lg" onPress={next} />}>
      <View style={{ gap: theme.space[3] }}>
        <Heading>Activa tu cuenta</Heading>
        <Text variant="body-lg" tone="muted">
          Tu fisioterapeuta te ha enviado una invitación. Abre el enlace o pega aquí el código.
        </Text>
      </View>
      <TextField
        label="Código de invitación"
        value={value}
        onChangeText={(t) => {
          setValue(t);
          setError(null);
        }}
        error={error}
        autoCapitalize="none"
        autoCorrect={false}
        multiline={false}
        returnKeyType="next"
        onSubmitEditing={next}
      />
    </Screen>
  );
}
