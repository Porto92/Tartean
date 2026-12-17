import type { Role } from "@tartean/domain";

/** Respuesta de GET /me (ver services/api/src/handlers/me.ts). */
export interface MeResponse {
  userId: string;
  role: Role;
  profileId: string;
  tenant: { tenantId: string; name?: string; plan?: string };
  professional?: { name: string; specialty?: string };
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  getToken: () => Promise<string | null>;
  /** Se llama cuando la API responde 401 o no hay token: hay que cerrar la sesión. */
  onUnauthorized: () => void;
  fetchImpl?: typeof fetch;
}

export interface ApiClient {
  request<T>(method: string, path: string, body?: unknown): Promise<T>;
  getMe(): Promise<MeResponse>;
}

export function createApiClient(opts: ApiClientOptions): ApiClient {
  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await opts.getToken();
    if (!token) {
      opts.onUnauthorized();
      throw new ApiError(401, "Sesión no iniciada");
    }
    const doFetch = opts.fetchImpl ?? fetch;
    const res = await doFetch(`${opts.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) {
      opts.onUnauthorized();
      throw new ApiError(401, "Sesión caducada");
    }
    if (!res.ok) {
      let message = `Error ${res.status}`;
      try {
        const data = (await res.json()) as { message?: string; error?: string };
        message = data.message ?? data.error ?? message;
      } catch {
        // cuerpo vacío o no JSON
      }
      throw new ApiError(res.status, message);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  return { request, getMe: () => request<MeResponse>("GET", "/me") };
}
