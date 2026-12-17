export interface WebConfig {
  userPoolId: string;
  userPoolClientId: string;
  apiUrl: string;
}

/** Lee la configuración de las variables VITE_*. Devuelve null si falta alguna. */
export function readConfig(env: ImportMetaEnv = import.meta.env): WebConfig | null {
  const { VITE_USER_POOL_ID: userPoolId, VITE_USER_POOL_CLIENT_ID: userPoolClientId, VITE_API_URL: apiUrl } = env;
  if (!userPoolId || !userPoolClientId || !apiUrl) return null;
  return { userPoolId, userPoolClientId, apiUrl: apiUrl.replace(/\/+$/, "") };
}
