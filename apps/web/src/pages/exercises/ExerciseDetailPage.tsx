import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArchiveBoxIcon, ArrowLeftIcon, DocumentDuplicateIcon, PencilSquareIcon } from "@heroicons/react/24/outline";
import type { FeedbackField } from "@tartean/domain";
import { useAuth } from "../../auth/AuthContext";
import { ApiError } from "../../api/client";
import { archiveExercise, copyExercise, getExercise, type ExerciseDto } from "../../api/exercises";
import { Button } from "../../ui";
import { DIFFICULTY_LABELS, MATERIAL_LABELS } from "./labels";
import { VideoPreview } from "./VideoPreview";

function feedbackSummary(f: FeedbackField): string {
  if (f.kind === "scale") return `${f.label}: escala de ${f.min} a ${f.max} (${f.minLabel} – ${f.maxLabel})`;
  if (f.kind === "boolean") return `${f.label}: sí o no`;
  return `${f.label}: texto libre`;
}

export function ExerciseDetailPage() {
  const { id = "" } = useParams();
  const { api } = useAuth();
  const navigate = useNavigate();
  const notice = (useLocation().state as { notice?: string } | null)?.notice;
  const [exercise, setExercise] = useState<ExerciseDto | null>(null);
  const [status, setStatus] = useState<"loading" | "error" | "notfound" | "ready">("loading");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let alive = true;
    setStatus("loading");
    getExercise(api, id)
      .then((e) => {
        if (!alive) return;
        setExercise(e);
        setStatus("ready");
      })
      .catch((err) => alive && setStatus(err instanceof ApiError && err.status === 404 ? "notfound" : "error"));
    return () => {
      alive = false;
    };
  }, [api, id]);

  useEffect(() => {
    if (confirming) panelRef.current?.focus();
  }, [confirming]);

  if (status === "loading")
    return (
      <p role="status" className="body">
        Cargando ejercicio…
      </p>
    );
  if (status === "notfound" || status === "error" || !exercise)
    return (
      <section role="alert" className="empty">
        <h2 className="title-md empty-title">{status === "notfound" ? "No encontramos este ejercicio" : "No hemos podido cargar el ejercicio"}</h2>
        <p className="body-lg empty-text">{status === "notfound" ? "Puede que se haya archivado o que el enlace no sea correcto." : "Inténtalo de nuevo en un momento."}</p>
        <Link to="/ejercicios" className="tt-btn tt-btn-secondary tt-btn-md link-btn empty-action">
          Volver a ejercicios
        </Link>
      </section>
    );

  const isCatalog = exercise.source === "catalog";

  async function onCopy() {
    setBusy(true);
    setActionError(null);
    try {
      const copy = await copyExercise(api, exercise!.exerciseId);
      navigate(`/ejercicios/${copy.exerciseId}/editar`, { state: { notice: "Ejercicio copiado a tu biblioteca. Ya puedes adaptarlo." } });
    } catch {
      setActionError("No hemos podido copiar el ejercicio. Inténtalo de nuevo.");
      setBusy(false);
    }
  }

  async function onArchive() {
    setBusy(true);
    setActionError(null);
    try {
      await archiveExercise(api, exercise!.exerciseId);
      navigate("/ejercicios", { state: { notice: `Has archivado "${exercise!.title}". Las pautas antiguas que lo usan no cambian.` } });
    } catch {
      setActionError("No hemos podido archivar el ejercicio. Inténtalo de nuevo.");
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <>
      <div>
        <Link to="/ejercicios" className="back-link">
          <ArrowLeftIcon width={24} height={24} aria-hidden="true" />
          Ejercicios
        </Link>
      </div>
      <div className="page-head">
        <div>
          <p className="eyebrow">
            {exercise.bodyZone} · {isCatalog ? "Catálogo común" : "Mi biblioteca"}
          </p>
          <h1 className="title-lg page-title">{exercise.title}</h1>
        </div>
        <div className="row-actions">
          {isCatalog ? (
            <Button onClick={() => void onCopy()} disabled={busy}>
              <DocumentDuplicateIcon width={24} height={24} aria-hidden="true" />
              Copiar a mi biblioteca
            </Button>
          ) : (
            <>
              <Link to={`/ejercicios/${exercise.exerciseId}/editar`} className="tt-btn tt-btn-primary tt-btn-md link-btn">
                <PencilSquareIcon width={24} height={24} aria-hidden="true" />
                Editar
              </Link>
              {!exercise.archived ? (
                <Button variant="secondary" onClick={() => setConfirming(true)} disabled={busy}>
                  <ArchiveBoxIcon width={24} height={24} aria-hidden="true" />
                  Archivar
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>

      {notice ? (
        <p role="status" className="form-notice">
          {notice}
        </p>
      ) : null}
      {actionError ? (
        <p role="alert" className="form-error">
          {actionError}
        </p>
      ) : null}
      {exercise.archived ? <p className="form-notice">Este ejercicio está archivado: ya no aparece en tu biblioteca.</p> : null}
      {confirming ? (
        <section ref={panelRef} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby="archivar-titulo" aria-describedby="archivar-texto" className="confirm-panel">
          <h2 id="archivar-titulo" className="title-sm">
            ¿Archivar este ejercicio?
          </h2>
          <p id="archivar-texto" className="body">
            Dejará de aparecer en tu biblioteca. No se borra: las pautas que ya lo incluyen siguen igual.
          </p>
          <div className="row-actions">
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button onClick={() => void onArchive()} disabled={busy}>
              Sí, archivar
            </Button>
          </div>
        </section>
      ) : null}

      <div className="detail-grid">
        <section aria-labelledby="sec-video" className="detail-block">
          <h2 id="sec-video" className="title-sm">
            Vídeo
          </h2>
          <VideoPreview exerciseId={exercise.exerciseId} media={exercise.media} />
        </section>
        <section aria-labelledby="sec-datos" className="detail-block">
          <h2 id="sec-datos" className="title-sm">
            Datos
          </h2>
          <dl className="exercise-facts">
            <dt>Dificultad</dt>
            <dd>{DIFFICULTY_LABELS[exercise.difficulty]}</dd>
            {exercise.goal ? (
              <>
                <dt>Objetivo</dt>
                <dd>{exercise.goal}</dd>
              </>
            ) : null}
            <dt>Material</dt>
            <dd>
              <ul className="tt-card-materials detail-materials">
                {exercise.materials.map((m) => (
                  <li key={m}>{MATERIAL_LABELS[m]}</li>
                ))}
              </ul>
            </dd>
          </dl>
        </section>
        <section aria-labelledby="sec-pasos" className="detail-block">
          <h2 id="sec-pasos" className="title-sm">
            Pasos
          </h2>
          <ol className="body-lg detail-list">
            {exercise.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </section>
        {exercise.commonMistakes.length > 0 ? (
          <section aria-labelledby="sec-errores" className="detail-block">
            <h2 id="sec-errores" className="title-sm">
              Errores comunes
            </h2>
            <ul className="body-lg detail-list">
              {exercise.commonMistakes.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </section>
        ) : null}
        <section aria-labelledby="sec-feedback" className="detail-block">
          <h2 id="sec-feedback" className="title-sm">
            Feedback que se pide
          </h2>
          {exercise.feedbackFields.length === 0 ? (
            <p className="field-hint">No se pide feedback en este ejercicio.</p>
          ) : (
            <ul className="detail-list">
              {exercise.feedbackFields.map((f) => (
                <li key={f.key}>{feedbackSummary(f)}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
