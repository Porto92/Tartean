import { z } from "zod";

/** Vídeos de ejercicios: tipos permitidos (con su extensión) y tamaño máximo. */
export const ALLOWED_VIDEO_TYPES = { "video/mp4": "mp4", "video/quicktime": "mov" } as const;
export const VideoContentType = z.enum(["video/mp4", "video/quicktime"]);
export type VideoContentType = z.infer<typeof VideoContentType>;
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 3600;

export const UploadUrlRequest = z
  .object({
    contentType: VideoContentType,
    sizeBytes: z.number().int().min(1).max(MAX_VIDEO_BYTES),
  })
  .strict();

export const ConfirmMediaRequest = z
  .object({
    key: z.string().min(1).max(300),
    durationSeconds: z.number().int().min(1).max(MAX_VIDEO_SECONDS),
  })
  .strict();
