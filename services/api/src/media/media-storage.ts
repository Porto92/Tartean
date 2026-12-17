import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, S3ServiceException } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const UPLOAD_URL_SECONDS = 10 * 60;
export const READ_URL_SECONDS = 60 * 60;

export interface ObjectInfo {
  contentType?: string;
  sizeBytes: number;
}

/** Todo lo que la API necesita de S3. Los handlers dependen de esta interfaz, no del SDK. */
export interface MediaStorage {
  /** URL PUT firmada con tipo y tamaño fijados: S3 rechaza una subida que no cuadre. */
  presignUpload(key: string, contentType: string, sizeBytes: number): Promise<{ url: string; expiresInSeconds: number }>;
  presignRead(key: string): Promise<{ url: string; expiresInSeconds: number }>;
  /** undefined si el objeto no existe. */
  head(key: string): Promise<ObjectInfo | undefined>;
}

export class S3MediaStorage implements MediaStorage {
  constructor(
    private readonly s3: S3Client,
    private readonly bucket: string,
  ) {}

  async presignUpload(key: string, contentType: string, sizeBytes: number) {
    const url = await getSignedUrl(
      this.s3,
      new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType, ContentLength: sizeBytes }),
      // Que Content-Type y Content-Length formen parte de la firma.
      { expiresIn: UPLOAD_URL_SECONDS, signableHeaders: new Set(["content-type", "content-length"]) },
    );
    return { url, expiresInSeconds: UPLOAD_URL_SECONDS };
  }

  async presignRead(key: string) {
    const url = await getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: READ_URL_SECONDS });
    return { url, expiresInSeconds: READ_URL_SECONDS };
  }

  async head(key: string): Promise<ObjectInfo | undefined> {
    try {
      const res = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { contentType: res.ContentType, sizeBytes: res.ContentLength ?? 0 };
    } catch (e) {
      if (e instanceof S3ServiceException && (e.name === "NotFound" || e.$metadata?.httpStatusCode === 404)) return undefined;
      throw e;
    }
  }
}

/** Acceso de un paciente a un ejercicio. */
export interface PatientExerciseAccess {
  canPatientSeeExercise(tenantId: string, patientId: string, exerciseId: string): Promise<boolean>;
}

/**
 * Implementación provisional: ningún paciente ve vídeos hasta que existan las pautas.
 * TODO(#6): consultar las pautas del paciente y devolver true si el ejercicio está en la vigente.
 */
export const denyAllPatientAccess: PatientExerciseAccess = {
  async canPatientSeeExercise() {
    return false;
  },
};
