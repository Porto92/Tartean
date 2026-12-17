import { useState } from "react";
import { Redirect, useRouter } from "expo-router";
import { View } from "react-native";
import { ActivationError, acceptInvitation } from "../src/api/client";
import { useActivation } from "../src/activation/ActivationProvider";
import { CONSENTS, type ConsentId } from "../src/activation/consents";
import { Button, Checkbox, Heading, Notice, Screen, Text } from "../src/ui";
import { useTheme } from "../src/theme";

export default function Consents() {
  const router = useRouter();
  const theme = useTheme();
  const activation = useActivation();
  const [accepted, setAccepted] = useState<Record<ConsentId, boolean>>({ "datos-salud": false, privacidad: false });
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ActivationError | null>(null);

  if (!activation.token || !activation.password) return <Redirect href="/invitacion" />;
  const all = CONSENTS.every((c) => accepted[c.id]);

  const submit = async () => {
    setBusy(true);
    setFailure(null);
    try {
      const { email } = await acceptInvitation(activation.token!, activation.password);
      activation.setEmail(email);
      activation.reset();
      router.replace("/listo");
    } catch (err) {
      setFailure(err instanceof ActivationError ? err : new ActivationError("server", "Algo no ha ido bien por nuestra parte. Inténtalo de nuevo en unos minutos.", "retry"));
    } finally {
      setBusy(false);
    }
  };

  const nextAction =
    failure?.next === "login" ? (
      <Button title="Iniciar sesión" variant="secondary" onPress={() => router.replace("/iniciar-sesion")} />
    ) : failure?.next === "invitation" ? (
      <Button title="Volver al código" variant="secondary" onPress={() => router.dismissTo("/invitacion")} />
    ) : failure?.next === "password" ? (
      <Button title="Cambiar la contraseña" variant="secondary" onPress={() => router.back()} />
    ) : null;

  return (
    <Screen footer={<Button title="Crear mi cuenta" size="lg" disabled={!all} loading={busy} onPress={submit} />}>
      <View style={{ gap: theme.space[3] }}>
        <Heading>Un último paso</Heading>
        <Text variant="body-lg" tone="muted">
          Para crear tu cuenta necesitamos que aceptes lo siguiente.
        </Text>
      </View>
      <Notice kind="borrador" title="BORRADOR">
        Este texto es provisional y aún no tiene revisión legal. Se sustituirá por el definitivo antes de usar la app con pacientes reales.
      </Notice>
      <View accessibilityRole="list">
        {CONSENTS.map((c) => (
          <Checkbox key={c.id} label={c.label} checked={accepted[c.id]} onChange={(v) => setAccepted((a) => ({ ...a, [c.id]: v }))} />
        ))}
      </View>
      {failure ? (
        <View style={{ gap: theme.space[3] }}>
          <Notice kind="error" title="No hemos podido crear tu cuenta">
            {failure.message}
          </Notice>
          {nextAction}
        </View>
      ) : null}
    </Screen>
  );
}
