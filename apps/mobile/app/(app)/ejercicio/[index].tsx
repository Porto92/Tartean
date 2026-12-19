import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { validateAnswers } from "@tartean/domain";
import { Button, FeedbackScale, Heading, Notice, Screen, Text, TextField } from "../../../src/ui";
import { useTheme } from "../../../src/theme";
import { SIDE_LABEL, doseLabel, estimateMinutes, materialLabels } from "../../../src/today/logic";
import { useToday } from "../../../src/today/TodayProvider";

type Phase = "detalle" | "feedback" | "enviado";
type Answers = Record<string, number | boolean | string>;

/** Detalle del ejercicio, feedback al terminar y confirmación. Todo en una pantalla para llegar en 3 toques. */
export default function ExerciseDetail() {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ index?: string }>();
  const { today, statusOf, submit } = useToday();
  const [phase, setPhase] = useState<Phase>("detalle");
  const [completed, setCompleted] = useState(true);
  const [answers, setAnswers] = useState<Answers>({});
  const [sending, setSending] = useState(false);
  const [sentNow, setSentNow] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const item = today?.items.find((i) => String(i.index) === params.index);
  const back = () => router.replace("/hoy");

  if (!item) {
    return (
      <Screen footer={<Button title="Volver a hoy" onPress={back} />}>
        <Heading>No encontramos este ejercicio</Heading>
        <Text variant="body-lg">Vuelve a la pantalla de hoy y elige otro.</Text>
      </Screen>
    );
  }

  const alreadyDone = statusOf(item) === "hecho";
  const material = materialLabels(item.materials);
  const missing = validateAnswers(item.feedbackFields, answers, completed);

  const send = async () => {
    setProblem(null);
    if (missing.length > 0) {
      setProblem(completed ? "Cuéntanos cómo ha ido para poder guardarlo." : "Revisa tus respuestas.");
      return;
    }
    setSending(true);
    try {
      const res = await submit({ exerciseId: item.exerciseId, completed, ...(completed ? { setsDone: item.dose.sets } : {}), answers });
      setSentNow(res.sent);
      setPhase("enviado");
    } catch {
      setProblem("No hemos podido guardarlo en tu móvil. Inténtalo de nuevo.");
    } finally {
      setSending(false);
    }
  };

  if (phase === "enviado") {
    const left = today?.items.filter((i) => i.exerciseId !== item.exerciseId && statusOf(i) !== "hecho").length ?? 0;
    return (
      <Screen footer={<Button title="Volver a hoy" onPress={back} />}>
        <View style={{ gap: theme.space[3], backgroundColor: theme.colors["peach-soft"], borderRadius: theme.radius.lg, padding: theme.space[6] }}>
          <Heading variant="title-md" style={{ color: theme.colors["on-peach"] }}>
            {completed ? "Bien hecho" : "Gracias por contárnoslo"}
          </Heading>
          <Text variant="body-lg" style={{ color: theme.colors["on-peach"] }}>
            {completed
              ? left === 0
                ? "Has terminado todo por hoy. Tu fisioterapeuta verá cómo te ha ido."
                : "Cada ejercicio cuenta. Cuando quieras, sigue con el siguiente."
              : "Hay días en que cuesta más, y no pasa nada. Tu fisioterapeuta lo tendrá en cuenta para ajustar tu pauta."}
          </Text>
        </View>
        {!sentNow ? <Notice kind="info">{"Lo hemos guardado en tu móvil. Se enviará solo cuando vuelva la conexión."}</Notice> : null}
      </Screen>
    );
  }

  const footer =
    phase === "detalle" ? (
      alreadyDone ? (
        <Button title="Volver a hoy" variant="secondary" onPress={back} />
      ) : (
        <>
          <Button title="He terminado" onPress={() => setPhase("feedback")} />
          <Button title="Volver a hoy" variant="ghost" onPress={back} />
        </>
      )
    ) : (
      <>
        <Button title="Enviar" loading={sending} onPress={send} />
        <Button title="Volver al ejercicio" variant="ghost" onPress={() => setPhase("detalle")} />
      </>
    );

  return (
    <Screen footer={footer}>
      <View style={{ gap: theme.space[2] }}>
        <Text variant="caption" tone="muted" style={{ textTransform: "uppercase" }}>
          {item.bodyZone}
        </Text>
        <Heading>{item.title}</Heading>
        <Text variant="label">
          {[`${estimateMinutes(item.dose)} min`, doseLabel(item.dose), item.dose.side ? SIDE_LABEL[item.dose.side] : null].filter(Boolean).join(" · ")}
        </Text>
        {alreadyDone ? (
          <Text variant="label" tone="success">
            Hecho hoy
          </Text>
        ) : null}
      </View>

      {phase === "detalle" ? (
        <>
          {item.mediaCount > 0 ? <Notice kind="info">Tu fisioterapeuta ha añadido un vídeo a este ejercicio. Lo verás aquí en una próxima versión.</Notice> : null}
          {item.notes ? <Notice kind="info" title="Nota de tu fisioterapeuta">{item.notes}</Notice> : null}
          <View style={{ gap: theme.space[3] }}>
            <Heading variant="title-sm">Cómo se hace</Heading>
            {item.steps.map((s, n) => (
              <Text key={n} variant="body-lg">
                {`${n + 1}. ${s}`}
              </Text>
            ))}
          </View>
          {item.commonMistakes.length > 0 ? (
            <View style={{ gap: theme.space[2] }}>
              <Heading variant="title-sm">Errores comunes</Heading>
              {item.commonMistakes.map((m, n) => (
                <Text key={n} variant="body">{`• ${m}`}</Text>
              ))}
            </View>
          ) : null}
          <View style={{ gap: theme.space[2] }}>
            <Heading variant="title-sm">Material</Heading>
            <Text variant="body">{material.length ? material.join(", ") : "No necesitas material."}</Text>
          </View>
        </>
      ) : (
        <View style={{ gap: theme.space[6] }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.space[2] }}>
            <Button title="Lo he hecho" size="md" variant={completed ? "primary" : "secondary"} onPress={() => setCompleted(true)} accessibilityState={{ selected: completed }} />
            <Button title="No he podido" size="md" variant={completed ? "secondary" : "primary"} onPress={() => setCompleted(false)} accessibilityState={{ selected: !completed }} />
          </View>
          {!completed ? <Text variant="body">Sin problema. Cuéntanos lo que quieras y lo verá tu fisioterapeuta.</Text> : null}
          {item.feedbackFields.map((f) =>
            f.kind === "scale" ? (
              <FeedbackScale
                key={f.key}
                label={f.label}
                min={f.min}
                max={f.max}
                minLabel={f.minLabel}
                maxLabel={f.maxLabel}
                value={typeof answers[f.key] === "number" ? (answers[f.key] as number) : null}
                onChange={(v) => setAnswers((a) => ({ ...a, [f.key]: v }))}
              />
            ) : f.kind === "boolean" ? (
              <View key={f.key} style={{ gap: theme.space[3] }}>
                <Text variant="title-sm">{f.label}</Text>
                <View style={{ flexDirection: "row", gap: theme.space[2] }}>
                  <Button title="Sí" variant={answers[f.key] === true ? "primary" : "secondary"} onPress={() => setAnswers((a) => ({ ...a, [f.key]: true }))} />
                  <Button title="No" variant={answers[f.key] === false ? "primary" : "secondary"} onPress={() => setAnswers((a) => ({ ...a, [f.key]: false }))} />
                </View>
              </View>
            ) : (
              <TextField
                key={f.key}
                label={`${f.label} (opcional)`}
                multiline
                maxLength={f.maxLength}
                value={typeof answers[f.key] === "string" ? (answers[f.key] as string) : ""}
                onChangeText={(t) =>
                  setAnswers((a) => {
                    const { [f.key]: _drop, ...rest } = a;
                    return t ? { ...rest, [f.key]: t } : rest;
                  })
                }
              />
            ),
          )}
          {problem ? <Notice kind="error">{problem}</Notice> : null}
          <Text variant="caption" tone="muted">
            Si no hay conexión, lo guardamos en tu móvil y lo enviamos después.
          </Text>
        </View>
      )}
    </Screen>
  );
}
