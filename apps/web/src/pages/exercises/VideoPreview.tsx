import { useEffect, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { getVideoUrl } from "../../api/media";
import type { Exercise } from "@tartean/domain";

/** Reproduce el primer vídeo del ejercicio con una URL firmada que pide a la API. */
export function VideoPreview({ exerciseId, media }: { exerciseId: string; media: Exercise["media"] }) {
  const { api } = useAuth();
  const index = media.findIndex((m) => m.kind === "video");
  const sig = index >= 0 ? JSON.stringify(media[index]) : "";
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (index < 0) return;
    let alive = true;
    setUrl(null);
    setFailed(false);
    getVideoUrl(api, exerciseId, index)
      .then((r) => alive && setUrl(r.url))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [api, exerciseId, index, sig]);

  if (index < 0) return <p className="field-hint">Este ejercicio todavía no tiene vídeo.</p>;
  if (failed) return <p className="form-error" role="alert">No se ha podido cargar el vídeo. Vuelve a abrir el ejercicio en un momento.</p>;
  if (!url) return <p className="field-hint" role="status">Cargando vídeo…</p>;
  return (
    <video className="video-preview" src={url} controls preload="metadata" aria-label="Vídeo del ejercicio">
      Tu navegador no puede reproducir este vídeo.
    </video>
  );
}
