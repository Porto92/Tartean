import { useState } from "react";
import { Redirect, useRouter } from "expo-router";
import { View } from "react-native";
import { useActivation } from "../src/activation/ActivationProvider";
import { PASSWORD_RULES, isPasswordValid } from "../src/activation/password";
import { Button, Heading, Screen, Text, TextField } from "../src/ui";
import { useTheme } from "../src/theme";

export default function CreatePassword() {
  const router = useRouter();
  const theme = useTheme();
  const activation = useActivation();
  const [password, setPassword] = useState(activation.password);
  const [confirm, setConfirm] = useState(activation.password);
  const [touchedConfirm, setTouchedConfirm] = useState(false);

  if (!activation.token) return <Redirect href="/invitacion" />;

  const valid = isPasswordValid(password);
  const matches = password === confirm;
  const canContinue = valid && matches && confirm.length > 0;

  return (
    <Screen
      footer={
        <Button
          title="Continuar"
          size="lg"
          disabled={!canContinue}
          onPress={() => {
            activation.setPassword(password);
            router.push("/consentimientos");
          }}
        />
      }
    >
      <View style={{ gap: theme.space[3] }}>
        <Heading>Crea tu contraseña</Heading>
        <Text variant="body-lg" tone="muted">
          Con ella entrarás a la app. Guárdala en un lugar seguro.
        </Text>
      </View>
      <TextField label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="newPassword" autoComplete="new-password" />
      {/* Lista en vivo: cada requisito dice si se cumple con texto, no solo con color. */}
      <View accessibilityRole="list" style={{ gap: theme.space[1] }}>
        {PASSWORD_RULES.map((rule) => {
          const ok = rule.test(password);
          return (
            <Text key={rule.id} variant="body" tone={ok ? "success" : "muted"} accessibilityLabel={`${rule.label}: ${ok ? "cumplido" : "pendiente"}`}>
              {ok ? "Listo: " : "Falta: "}
              {rule.label}
            </Text>
          );
        })}
      </View>
      <TextField
        label="Repite la contraseña"
        value={confirm}
        onChangeText={(t) => {
          setConfirm(t);
          setTouchedConfirm(true);
        }}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        error={touchedConfirm && confirm.length > 0 && !matches ? "Las contraseñas no coinciden" : null}
      />
    </Screen>
  );
}
