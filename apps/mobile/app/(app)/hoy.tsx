import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { UnauthorizedError, getMe, type MeResponse } from "../../src/api/client";
import { useAuth } from "../../src/auth/AuthProvider";
import { Button, Heading, Notice, Screen, Text } from "../../src/ui";
import { useTheme } from "../../src/theme";

/** Pantalla provisional: el plan de hoy llega en otra issue. */
export default function Today() {
  const theme = useTheme();
  const { getToken, signOut } = useAuth();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const token = await getToken();
      if (!token) return; // sesión caducada: AuthProvider ya ha cerrado sesión
      setMe(await getMe(token));
    } catch (err) {
      if (err instanceof UnauthorizedError) await signOut();
      else setError(err instanceof Error ? err.message : "No hemos podido cargar tus datos.");
    }
  }, [getToken, signOut]);

  useEffect(() => {
    void load();
    // Solo al abrir la pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const notPatient = me !== null && me.role !== "paciente";

  return (
    <Screen footer={<Button title="Cerrar sesión" variant="secondary" onPress={signOut} />}>
      <Heading>Hoy</Heading>
      {error ? (
        <View style={{ gap: theme.space[3] }}>
          <Notice kind="error">{error}</Notice>
          <Button title="Reintentar" variant="secondary" onPress={load} />
        </View>
      ) : notPatient ? (
        <Notice kind="info">Esta app es para pacientes. Si eres profesional, entra desde la web de Tartean.</Notice>
      ) : (
        <View style={{ gap: theme.space[3], backgroundColor: theme.colors["peach-soft"], borderRadius: theme.radius.lg, padding: theme.space[6] }}>
          <Text variant="title-md" style={{ color: theme.colors["on-peach"] }}>
            Hoy descansas
          </Text>
          <Text variant="body-lg" style={{ color: theme.colors["on-peach"] }}>
            Todavía no tienes ejercicios para hoy. Cuando tu fisioterapeuta te prepare la pauta, aparecerá aquí.
          </Text>
          {me?.tenant.name ? (
            <Text variant="caption" style={{ color: theme.colors["on-peach"] }}>
              Tu consulta: {me.tenant.name}
            </Text>
          ) : null}
        </View>
      )}
    </Screen>
  );
}
