export interface Session {
  email: string;
  /** JWT que la API valida (audiencia = app client). */
  idToken: string;
  refreshToken: string;
  /** ms desde epoch en que caduca el idToken. */
  expiresAt: number;
}
