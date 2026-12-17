import type { Exercise, VideoContentType } from "@tartean/domain";
import type { ApiClient } from "./client";

export interface UploadUrlResponse {
  /** Clave en la zona pendiente (uploads-pending/…): es la que se confirma después. */
  key: string;
  uploadUrl: string;
  method: "PUT";
  expiresInSeconds: number;
  headers: Record<string, string>;
}

export const requestUploadUrl = (api: ApiClient, exerciseId: string, contentType: VideoContentType, sizeBytes: number) =>
  api.request<UploadUrlResponse>("POST", `/exercises/${exerciseId}/media/upload-url`, { contentType, sizeBytes });

export const confirmVideo = (api: ApiClient, exerciseId: string, key: string, durationSeconds: number) =>
  api.request<Exercise>("POST", `/exercises/${exerciseId}/media/confirm`, { key, durationSeconds });

export const getVideoUrl = (api: ApiClient, exerciseId: string, index: number) =>
  api.request<{ url: string; expiresInSeconds: number }>("GET", `/exercises/${exerciseId}/media/${index}/url`);

export class UploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadError";
  }
}

export interface UploadOptions {
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
  xhrFactory?: () => XMLHttpRequest;
}

/**
 * Sube el fichero con un PUT a la URL firmada. Se usa XMLHttpRequest (y no fetch)
 * porque es lo que da progreso real de subida. Las cabeceras son exactamente las que dio la API.
 */
export function uploadFile(uploadUrl: string, headers: Record<string, string>, file: Blob, opts: UploadOptions = {}): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const xhr = (opts.xhrFactory ?? (() => new XMLHttpRequest()))();
    xhr.open("PUT", uploadUrl);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) opts.onProgress?.(Math.min(1, e.loaded / e.total));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        opts.onProgress?.(1);
        resolve();
      } else reject(new UploadError(`El almacenamiento respondió ${xhr.status}`));
    };
    xhr.onerror = () => reject(new UploadError("Se cortó la conexión durante la subida"));
    xhr.ontimeout = () => reject(new UploadError("La subida tardó demasiado"));
    xhr.onabort = () => reject(new UploadError("Subida cancelada"));
    opts.signal?.addEventListener("abort", () => xhr.abort());
    xhr.send(file);
  });
}

/** Lee la duración con un <video> oculto (no se añade al documento). */
export function readVideoDuration(file: Blob): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = () => URL.revokeObjectURL(url);
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => {
      done();
      const d = Math.round(video.duration);
      if (Number.isFinite(d) && d >= 1) resolve(d);
      else reject(new Error("No se ha podido leer la duración del vídeo"));
    };
    video.onerror = () => {
      done();
      reject(new Error("No se ha podido leer el vídeo. Prueba con otro fichero .mp4 o .mov"));
    };
    video.src = url;
  });
}
