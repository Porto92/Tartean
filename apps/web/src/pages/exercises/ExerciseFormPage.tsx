import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowDownIcon, ArrowLeftIcon, ArrowUpIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import type { FeedbackField, Material } from "@tartean/domain";
import { useAuth } from "../../auth/AuthContext";
import { ApiError } from "../../api/client";
import { createExercise, getExercise, updateExercise, type ExerciseDto } from "../../api/exercises";
import { Button, Chip } from "../../ui";
import { DIFFICULTIES, DIFFICULTY_LABELS, MATERIALS, MATERIAL_LABELS, ZONES } from "./labels";
import {
  emptyForm,
  formFromExercise,
  hasErrors,
  moveItem,
  newFeedback,
  toInput,
  uid,
  validateForm,
  validateVideoFile,
  type FeedbackDraft,
  type FormErrors,
  type FormState,
  type StepItem,
} from "./form-model";
import { VideoPreview } from "./VideoPreview";
import { VideoUploader } from "./VideoUploader";

export function ExerciseFormPage() {
  const { id } = useParams();
  const isEdit = id !== undefined;
  const { api } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;

  const [form, setForm] = useState<FormState>(emptyForm);
  const [exercise, setExercise] = useState<ExerciseDto | null>(null);
  const [load, setLoad] = useState<"loading" | "error" | "notfound" | "ready">(isEdit ? "loading" : "ready");
  const [errors, setErrors] = useState<FormErrors | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; file: File } | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isEdit) return;
    let alive = true;
    setLoad("loading");
    getExercise(api, id)
      .then((e) => {
        if (!alive) return;
        setExercise(e);
        setForm(formFromExercise(e));
        setLoad("ready");
      })
      .catch((err) => alive && setLoad(err instanceof ApiError && err.status === 404 ? "notfound" : "error"));
    return () => {
      alive = false;
    };
  }, [api, id, isEdit]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const checked = validateVideoFile(f);
    if (!checked.ok) {
      setFileError(checked.message);
      return;
    }
    setFileError(null);
    setPendingFile(f);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    const found = validateForm(form);
    if (hasErrors(found)) {
      setErrors(found);
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    setErrors(null);
    setSaving(true);
    try {
      if (isEdit && exercise) {
        await updateExercise(api, exercise.exerciseId, toInput(form, exercise.media));
        navigate(`/ejercicios/${exercise.exerciseId}`, { state: { notice: "Cambios guardados." } });
      } else {
        const made = await createExercise(api, toInput(form, []));
        if (pendingFile) {
          setCreated({ id: made.exerciseId, file: pendingFile });
          setSaving(false);
        } else navigate(`/ejercicios/${made.exerciseId}`, { state: { notice: "Ejercicio creado." } });
      }
    } catch (err) {
      setSubmitError(err instanceof ApiError && err.status < 500 ? `No hemos podido guardar: ${err.message}` : "No hemos podido guardar el ejercicio. Inténtalo de nuevo.");
      setSaving(false);
    }
  }

  if (load === "loading")
    return (
      <p role="status" className="body">
        Cargando ejercicio…
      </p>
    );
  if (load === "notfound" || load === "error")
    return (
      <section role="alert" className="empty">
        <h2 className="title-md empty-title">{load === "notfound" ? "No encontramos este ejercicio" : "No hemos podido cargar el ejercicio"}</h2>
        <Link to="/ejercicios" className="tt-btn tt-btn-secondary tt-btn-md link-btn empty-action">
          Volver a ejercicios
        </Link>
      </section>
    );
  // El catálogo común es de solo lectura: se ve, no se edita.
  if (exercise?.source === "catalog") return <Navigate to={`/ejercicios/${exercise.exerciseId}`} replace />;

  if (created) {
    return (
      <>
        <h1 className="title-lg page-title">Subiendo el vídeo</h1>
        <p className="body">El ejercicio ya está guardado. Falta el vídeo.</p>
        <VideoUploader
          exerciseId={created.id}
          initialFile={created.file}
          onUploaded={() => navigate(`/ejercicios/${created.id}`, { state: { notice: "Ejercicio creado con su vídeo." } })}
          onSkip={() => navigate(`/ejercicios/${created.id}`, { state: { notice: "Ejercicio creado sin vídeo. Puedes añadirlo desde Editar." } })}
        />
      </>
    );
  }

  const e = errors;
  const flat = e
    ? [e.title, e.bodyZone, e.goal, e.steps, e.mistakes, e.materials, e.feedback, ...Object.values(e.feedbackItems)].filter((x): x is string => !!x)
    : [];

  return (
    <>
      <div>
        <Link to={isEdit && exercise ? `/ejercicios/${exercise.exerciseId}` : "/ejercicios"} className="back-link">
          <ArrowLeftIcon width={24} height={24} aria-hidden="true" />
          {isEdit ? "Volver al ejercicio" : "Ejercicios"}
        </Link>
      </div>
      <h1 className="title-lg page-title">{isEdit ? "Editar ejercicio" : "Nuevo ejercicio"}</h1>
      {notice ? (
        <p role="status" className="form-notice">
          {notice}
        </p>
      ) : null}

      <form className="exercise-form" onSubmit={(ev) => void onSubmit(ev)} noValidate>
        {flat.length > 0 ? (
          <div ref={summaryRef} tabIndex={-1} role="alert" className="form-summary">
            <p className="form-error">Revisa estos puntos antes de guardar:</p>
            <ul>
              {flat.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="ej-titulo">Título</label>
          <input id="ej-titulo" className="input" value={form.title} maxLength={200} aria-invalid={!!e?.title} aria-describedby={e?.title ? "ej-titulo-err" : undefined} onChange={(ev) => set("title", ev.target.value)} />
          {e?.title ? <p id="ej-titulo-err" className="form-error">{e.title}</p> : null}
        </div>

        <div className="field">
          <label htmlFor="ej-zona">Zona del cuerpo</label>
          <input id="ej-zona" className="input" list="ej-zonas" value={form.bodyZone} aria-invalid={!!e?.bodyZone} aria-describedby={e?.bodyZone ? "ej-zona-err" : undefined} onChange={(ev) => set("bodyZone", ev.target.value)} />
          <datalist id="ej-zonas">
            {ZONES.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
          {e?.bodyZone ? <p id="ej-zona-err" className="form-error">{e.bodyZone}</p> : null}
        </div>

        <div className="field">
          <label htmlFor="ej-objetivo">Objetivo (opcional)</label>
          <input id="ej-objetivo" className="input" value={form.goal} aria-invalid={!!e?.goal} aria-describedby={e?.goal ? "ej-objetivo-err" : undefined} onChange={(ev) => set("goal", ev.target.value)} />
          <p className="field-hint">Una frase para el paciente, por ejemplo: "Ganar movilidad del hombro".</p>
          {e?.goal ? <p id="ej-objetivo-err" className="form-error">{e.goal}</p> : null}
        </div>

        <fieldset className="fieldset">
          <legend>Dificultad</legend>
          <div className="chip-row">
            {DIFFICULTIES.map((d) => (
              <Chip key={d} selected={form.difficulty === d} onClick={() => set("difficulty", d)}>
                {DIFFICULTY_LABELS[d]}
              </Chip>
            ))}
          </div>
        </fieldset>

        <ListEditor
          legend="Pasos"
          itemLabel="Paso"
          addLabel="Añadir paso"
          items={form.steps}
          onChange={(v) => set("steps", v)}
          error={e?.steps}
          multiline
        />
        <ListEditor
          legend="Errores comunes (opcional)"
          itemLabel="Error común"
          addLabel="Añadir error común"
          items={form.mistakes}
          onChange={(v) => set("mistakes", v)}
          error={e?.mistakes}
          multiline
        />

        <fieldset className="fieldset">
          <legend>Material</legend>
          <div className="chip-row">
            {MATERIALS.map((m) => (
              <Chip
                key={m}
                selected={form.materials.includes(m)}
                onClick={() => set("materials", toggleMaterial(form.materials, m))}
              >
                {MATERIAL_LABELS[m]}
              </Chip>
            ))}
          </div>
          {e?.materials ? <p className="form-error">{e.materials}</p> : null}
        </fieldset>

        <FeedbackEditor items={form.feedback} onChange={(v) => set("feedback", v)} errors={e} />

        <fieldset className="fieldset">
          <legend>Vídeo</legend>
          {isEdit && exercise ? (
            <>
              <VideoPreview exerciseId={exercise.exerciseId} media={exercise.media} />
              <VideoUploader exerciseId={exercise.exerciseId} onUploaded={(updated) => setExercise({ ...updated, source: "own" })} />
              <p className="field-hint">El vídeo se guarda al terminar la subida, aunque no pulses "Guardar cambios".</p>
            </>
          ) : (
            <>
              <label className="tt-btn tt-btn-secondary video-pick">
                <span>{pendingFile ? "Cambiar vídeo" : "Elegir vídeo"}</span>
                <input type="file" className="visually-hidden" accept=".mp4,.mov,video/mp4,video/quicktime" onChange={pickFile} />
              </label>
              <p className="field-hint">Vídeo .mp4 o .mov de hasta 200 MB. Se sube al guardar el ejercicio.</p>
              {pendingFile ? <p className="body">Vídeo elegido: {pendingFile.name}</p> : null}
              {fileError ? (
                <p role="alert" className="form-error">
                  {fileError}
                </p>
              ) : null}
            </>
          )}
        </fieldset>

        {submitError ? (
          <p role="alert" className="form-error">
            {submitError}
          </p>
        ) : null}
        <div className="row-actions">
          <Button type="submit" disabled={saving}>
            {saving ? "Guardando…" : isEdit ? "Guardar cambios" : "Crear ejercicio"}
          </Button>
          <Link to="/ejercicios" className="tt-btn tt-btn-ghost tt-btn-md link-btn">
            Cancelar
          </Link>
        </div>
      </form>
    </>
  );
}

const toggleMaterial = (cur: Material[], m: Material): Material[] => {
  if (cur.includes(m)) return cur.filter((x) => x !== m);
  // "Sin material" excluye al resto, y al revés.
  return m === "ninguno" ? ["ninguno"] : [...cur.filter((x) => x !== "ninguno"), m];
};

function ListEditor({
  legend,
  itemLabel,
  addLabel,
  items,
  onChange,
  error,
  multiline,
}: {
  legend: string;
  itemLabel: string;
  addLabel: string;
  items: StepItem[];
  onChange: (v: StepItem[]) => void;
  error?: string;
  multiline?: boolean;
}) {
  const update = (id: string, text: string) => onChange(items.map((i) => (i.id === id ? { ...i, text } : i)));
  return (
    <fieldset className="fieldset">
      <legend>{legend}</legend>
      <ol className="list-editor">
        {items.map((item, i) => {
          const name = `${itemLabel} ${i + 1}`;
          return (
            <li key={item.id} className="list-editor-row">
              <div className="field list-editor-field">
                <label htmlFor={item.id}>{name}</label>
                {multiline ? (
                  <textarea id={item.id} className="input textarea" rows={2} value={item.text} onChange={(ev) => update(item.id, ev.target.value)} />
                ) : (
                  <input id={item.id} className="input" value={item.text} onChange={(ev) => update(item.id, ev.target.value)} />
                )}
              </div>
              <div className="icon-actions">
                <IconButton label={`Subir ${name.toLowerCase()}`} disabled={i === 0} onClick={() => onChange(moveItem(items, i, -1))}>
                  <ArrowUpIcon width={24} height={24} aria-hidden="true" />
                </IconButton>
                <IconButton label={`Bajar ${name.toLowerCase()}`} disabled={i === items.length - 1} onClick={() => onChange(moveItem(items, i, 1))}>
                  <ArrowDownIcon width={24} height={24} aria-hidden="true" />
                </IconButton>
                <IconButton label={`Quitar ${name.toLowerCase()}`} onClick={() => onChange(items.filter((x) => x.id !== item.id))}>
                  <TrashIcon width={24} height={24} aria-hidden="true" />
                </IconButton>
              </div>
            </li>
          );
        })}
      </ol>
      {error ? <p className="form-error">{error}</p> : null}
      <div>
        <Button variant="secondary" onClick={() => onChange([...items, { id: uid(), text: "" }])}>
          <PlusIcon width={24} height={24} aria-hidden="true" />
          {addLabel}
        </Button>
      </div>
    </fieldset>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" className="icon-btn" aria-label={label} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

const KIND_LABELS: Record<FeedbackField["kind"], string> = { scale: "Escala", boolean: "Sí o no", text: "Texto libre" };

function FeedbackEditor({ items, onChange, errors }: { items: FeedbackDraft[]; onChange: (v: FeedbackDraft[]) => void; errors: FormErrors | null }) {
  const patch = (id: string, p: Partial<FeedbackDraft>) => onChange(items.map((d) => (d.id === id ? { ...d, ...p } : d)));
  return (
    <fieldset className="fieldset">
      <legend>Feedback que se pide al paciente</legend>
      <p className="field-hint">Lo que contestará después de hacer el ejercicio. Por defecto, una escala de dolor de 0 a 10.</p>
      {items.length === 0 ? <p className="field-hint">No se pedirá feedback en este ejercicio.</p> : null}
      <ul className="feedback-list">
        {items.map((d, i) => {
          const err = errors?.feedbackItems[d.id];
          const pre = `Pregunta ${i + 1}`;
          return (
            <li key={d.id} className="feedback-item">
              <div className="feedback-head">
                <p className="feedback-kind">
                  {pre} · {KIND_LABELS[d.kind]}
                </p>
                <IconButton label={`Quitar ${pre.toLowerCase()}`} onClick={() => onChange(items.filter((x) => x.id !== d.id))}>
                  <TrashIcon width={24} height={24} aria-hidden="true" />
                </IconButton>
              </div>
              <div className="field">
                <label htmlFor={`${d.id}-label`}>Etiqueta de {pre.toLowerCase()}</label>
                <input id={`${d.id}-label`} className="input" value={d.label} onChange={(ev) => patch(d.id, { label: ev.target.value })} />
              </div>
              {d.kind === "scale" ? (
                <div className="scale-grid">
                  <div className="field">
                    <label htmlFor={`${d.id}-min`}>Mínimo de {pre.toLowerCase()}</label>
                    <input id={`${d.id}-min`} className="input" inputMode="numeric" value={d.min} onChange={(ev) => patch(d.id, { min: ev.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor={`${d.id}-max`}>Máximo de {pre.toLowerCase()}</label>
                    <input id={`${d.id}-max`} className="input" inputMode="numeric" value={d.max} onChange={(ev) => patch(d.id, { max: ev.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor={`${d.id}-minl`}>Texto del mínimo de {pre.toLowerCase()}</label>
                    <input id={`${d.id}-minl`} className="input" value={d.minLabel} onChange={(ev) => patch(d.id, { minLabel: ev.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor={`${d.id}-maxl`}>Texto del máximo de {pre.toLowerCase()}</label>
                    <input id={`${d.id}-maxl`} className="input" value={d.maxLabel} onChange={(ev) => patch(d.id, { maxLabel: ev.target.value })} />
                  </div>
                </div>
              ) : null}
              {d.kind === "text" ? (
                <div className="field">
                  <label htmlFor={`${d.id}-len`}>Longitud máxima de {pre.toLowerCase()}</label>
                  <input id={`${d.id}-len`} className="input" inputMode="numeric" value={d.maxLength} onChange={(ev) => patch(d.id, { maxLength: ev.target.value })} />
                </div>
              ) : null}
              {err ? <p className="form-error">{err}</p> : null}
            </li>
          );
        })}
      </ul>
      {errors?.feedback ? <p className="form-error">{errors.feedback}</p> : null}
      <div className="row-actions">
        <Button variant="secondary" onClick={() => onChange([...items, newFeedback("scale")])}>
          <PlusIcon width={24} height={24} aria-hidden="true" />
          Añadir escala
        </Button>
        <Button variant="secondary" onClick={() => onChange([...items, newFeedback("boolean")])}>
          <PlusIcon width={24} height={24} aria-hidden="true" />
          Añadir sí o no
        </Button>
        <Button variant="secondary" onClick={() => onChange([...items, newFeedback("text")])}>
          <PlusIcon width={24} height={24} aria-hidden="true" />
          Añadir texto libre
        </Button>
      </div>
    </fieldset>
  );
}
