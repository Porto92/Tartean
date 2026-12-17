import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpTrayIcon } from "@heroicons/react/24/outline";
import type { Exercise } from "@tartean/domain";
import { useAuth } from "../../auth/AuthContext";
import { confirmVideo, readVideoDuration, requestUploadUrl, uploadFile } from "../../api/media";
import { Button } from "../../ui";
import { validateVideoFile } from "./form-model";

type State =
  | { phase: "idle" }
  | { phase: "uploading"; progress: number }
  | { phase: "confirming" }
  | { phase: "done" }
  | { phase: "error"; message: string };

export interface VideoUploaderProps {
  exerciseId: string;
  /** Fichero ya elegido (al crear el ejercicio): empieza a subirse solo. */
  initialFile?: File;
  onUploaded: (exercise: Exercise) => void;
  /** Solo en la pantalla de creación: permite seguir sin vídeo si la subida falla. */
  onSkip?: () => void;
}

export function VideoUploader({ exerciseId, initialFile, onUploaded, onSkip }: VideoUploaderProps) {
  const { api } = useAuth();
  const [state, setState] = useState<State>({ phase: "idle" });
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [pickError, setPickError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const started = useRef(false);

  const run = useCallback(
    async (f: File) => {
      const checked = validateVideoFile(f);
      if (!checked.ok) {
        setState({ phase: "error", message: checked.message });
        return;
      }
      const controller = new AbortController();
      abort.current = controller;
      setState({ phase: "uploading", progress: 0 });
      try {
        const durationSeconds = await readVideoDuration(f);
        const target = await requestUploadUrl(api, exerciseId, checked.contentType, f.size);
        await uploadFile(target.uploadUrl, target.headers, f, {
          signal: controller.signal,
          onProgress: (progress) => setState({ phase: "uploading", progress }),
        });
        setState({ phase: "confirming" });
        const updated = await confirmVideo(api, exerciseId, target.key, durationSeconds);
        setState({ phase: "done" });
        onUploaded(updated);
      } catch (err) {
        if (controller.signal.aborted) return;
        const detail = err instanceof Error ? err.message : "";
        setState({ phase: "error", message: `No se ha podido subir el vídeo. ${detail}`.trim() });
      }
    },
    [api, exerciseId, onUploaded],
  );

  // Subida automática del fichero elegido al crear. El ref evita repetirla con StrictMode.
  useEffect(() => {
    if (initialFile && !started.current) {
      started.current = true;
      void run(initialFile);
    }
  }, [initialFile, run]);

  useEffect(() => () => abort.current?.abort(), []);

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    const checked = validateVideoFile(picked);
    if (!checked.ok) {
      setPickError(checked.message);
      return;
    }
    setPickError(null);
    setFile(picked);
    void run(picked);
  }

  const busy = state.phase === "uploading" || state.phase === "confirming";

  return (
    <div className="video-uploader">
      <label className={`tt-btn tt-btn-secondary tt-btn-md video-pick${busy ? " is-disabled" : ""}`}>
        <ArrowUpTrayIcon width={24} height={24} aria-hidden="true" />
        <span>Elegir vídeo</span>
        <input type="file" className="visually-hidden" accept=".mp4,.mov,video/mp4,video/quicktime" onChange={onPick} disabled={busy} />
      </label>
      <p className="field-hint">Vídeo .mp4 o .mov de hasta 200 MB. Puedes grabarlo con el móvil.</p>
      {pickError ? (
        <p role="alert" className="form-error">
          {pickError}
        </p>
      ) : null}
      {state.phase === "uploading" ? (
        <div className="upload-progress">
          <label htmlFor="upload-progress">Subiendo {file?.name}</label>
          <progress id="upload-progress" max={100} value={Math.round(state.progress * 100)} aria-label="Progreso de la subida" />
          <span aria-hidden="true">{Math.round(state.progress * 100)} %</span>
        </div>
      ) : null}
      {state.phase === "confirming" ? (
        <p role="status" className="body">
          Terminando de guardar el vídeo…
        </p>
      ) : null}
      {state.phase === "done" ? (
        <p role="status" className="body">
          Vídeo subido.
        </p>
      ) : null}
      {state.phase === "error" ? (
        <div role="alert" className="upload-error">
          <p className="form-error">{state.message}</p>
          <div className="row-actions">
            {file ? (
              <Button variant="primary" onClick={() => void run(file)}>
                Reintentar
              </Button>
            ) : null}
            {onSkip ? (
              <Button variant="ghost" onClick={onSkip}>
                Seguir sin vídeo
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
