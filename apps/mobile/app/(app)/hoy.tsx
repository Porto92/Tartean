import { View } from "react-native";
import { useRouter } from "expo-router";
import { Button, ExerciseCard, Heading, Notice, Screen, Text } from "../../src/ui";
import { useTheme } from "../../src/theme";
import { exerciseCount, greeting, materialLabels, doseLabel, estimateMinutes, progressMessages, totalMinutes } from "../../src/today/logic";
import { useToday } from "../../src/today/TodayProvider";
import type { TodayStatus } from "../../src/today/types";

const EMPTY: Record<Exclude<TodayStatus, "activa">, { title: string; body: string }> = {
  sin_tratamiento: { title: "Ahora no tienes tratamiento activo", body: "Si crees que es un error, habla con tu fisioterapeuta." },
  sin_pauta: { title: "Todavía no tienes pauta", body: "Cuando tu fisioterapeuta te prepare los ejercicios, aparecerán aquí." },
  pauta_futura: { title: "Tu pauta aún no ha empezado", body: "Cuando llegue el día de inicio, tus ejercicios aparecerán aquí." },
  pauta_terminada: { title: "Tu pauta ha terminado", body: "Tu fisioterapeuta te preparará la siguiente cuando toque." },
};

/** Pantalla principal del paciente: qué toca hoy y cómo va. */
export default function Today() {
  const theme = useTheme();
  const router = useRouter();
  const { loading, error, today, stale, pending, streak, week, statusOf, refresh, signOutClean } = useToday();

  const items = today?.status === "activa" ? today.items : [];
  const hour = new Date().getHours();
  const pendingItems = items.filter((i) => statusOf(i) !== "hecho");
  const progress = progressMessages(streak, week);
  const minutesLeft = totalMinutes(pendingItems);

  return (
    <Screen footer={<Button title="Cerrar sesión" variant="ghost" onPress={signOutClean} />}>
      <View style={{ gap: theme.space[2] }}>
        <Heading>{greeting(hour)}</Heading>
        {items.length > 0 ? (
          <Text variant="body-lg" tone="muted">
            {pendingItems.length === 0
              ? "Has terminado todo lo de hoy."
              : `Hoy tienes ${exerciseCount(items.length)}${pendingItems.length < items.length ? `, te quedan ${pendingItems.length}` : ""}. Unos ${minutesLeft} min.`}
          </Text>
        ) : null}
      </View>

      {error ? (
        <View style={{ gap: theme.space[3] }}>
          <Notice kind="error">{error}</Notice>
          <Button title="Reintentar" variant="secondary" onPress={refresh} />
        </View>
      ) : null}
      {stale ? <Notice kind="info">Sin conexión. Te mostramos lo último que guardamos.</Notice> : null}
      {pending.length > 0 ? (
        <Notice kind="info" title="Guardado en tu móvil">
          {pending.length === 1
            ? "Tienes 1 registro por enviar. Se enviará solo cuando vuelva la conexión."
            : `Tienes ${pending.length} registros por enviar. Se enviarán solos cuando vuelva la conexión.`}
        </Notice>
      ) : null}

      {loading ? <Text tone="muted">Cargando tus ejercicios…</Text> : null}

      {today && today.status !== "activa" ? (
        <View style={{ gap: theme.space[3], backgroundColor: theme.colors["peach-soft"], borderRadius: theme.radius.lg, padding: theme.space[6] }}>
          <Text variant="title-md" style={{ color: theme.colors["on-peach"] }}>
            {EMPTY[today.status].title}
          </Text>
          <Text variant="body-lg" style={{ color: theme.colors["on-peach"] }}>
            {EMPTY[today.status].body}
          </Text>
        </View>
      ) : null}

      {today?.status === "activa" && items.length === 0 ? (
        <View style={{ gap: theme.space[3], backgroundColor: theme.colors["peach-soft"], borderRadius: theme.radius.lg, padding: theme.space[6] }}>
          <Text variant="title-md" style={{ color: theme.colors["on-peach"] }}>
            Hoy descansas
          </Text>
          <Text variant="body-lg" style={{ color: theme.colors["on-peach"] }}>
            Hoy no te toca ningún ejercicio. Disfruta del descanso.
          </Text>
        </View>
      ) : null}

      {items.length > 0 ? (
        <View style={{ gap: theme.space[4] }}>
          {items.map((item, n) => {
            const status = statusOf(item);
            return (
              <ExerciseCard
                key={item.index}
                title={item.title}
                zone={item.bodyZone}
                duration={`${estimateMinutes(item.dose)} min`}
                dose={doseLabel(item.dose)}
                materials={materialLabels(item.materials)}
                tone={n % 2 === 0 ? "mauve" : "peach"}
                completed={status === "hecho"}
                onStart={() => router.push(`/ejercicio/${item.index}`)}
              />
            );
          })}
        </View>
      ) : null}

      {progress.length > 0 ? (
        <View style={{ gap: theme.space[1], backgroundColor: theme.colors["orchid-soft"], borderRadius: theme.radius.md, padding: theme.space[4] }}>
          {progress.map((m) => (
            <Text key={m} variant="body">
              {m}
            </Text>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

