import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import { SignInError } from "../src/auth/cognito";
import { useAuth } from "../src/auth/AuthProvider";
import { Button, Heading, Notice, Screen, Text, TextField } from "../src/ui";
import { useTheme } from "../src/theme";

export default function SignIn() {
  const router = useRouter();
  const theme = useTheme();
  const { signIn } = useAuth();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      router.replace("/hoy");
    } catch (err) {
      setError(err instanceof SignInError ? err.message : "No hemos podido iniciar sesión. Inténtalo de nuevo en unos minutos.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen footer={<Button title="Iniciar sesión" size="lg" disabled={!email || !password} loading={busy} onPress={submit} />}>
      <View style={{ gap: theme.space[3] }}>
        <Heading>Te damos la bienvenida</Heading>
        <Text variant="body-lg" tone="muted">
          Entra con el email al que te llegó la invitación.
        </Text>
      </View>
      <TextField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="username" autoComplete="email" />
      <TextField label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="current-password" />
      {error ? <Notice kind="error">{error}</Notice> : null}
    </Screen>
  );
}
