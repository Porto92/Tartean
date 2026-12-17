import { ApiError, createApiClient } from "./client";

function setup(res: Partial<Response> & { status: number }, token: string | null = "tok") {
  const fetchImpl = vi.fn(async () => ({ ok: res.status < 400, json: async () => ({ ok: true }), ...res }) as Response);
  const onUnauthorized = vi.fn();
  const api = createApiClient({ baseUrl: "https://api.test", getToken: async () => token, onUnauthorized, fetchImpl });
  return { api, fetchImpl, onUnauthorized };
}

describe("cliente de API", () => {
  it("añade Authorization y llama a la URL base", async () => {
    const { api, fetchImpl } = setup({ status: 200 });
    await api.getMe();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.test/me");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });
  it("un 401 cierra la sesión", async () => {
    const { api, onUnauthorized } = setup({ status: 401 });
    await expect(api.getMe()).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });
  it("sin token cierra la sesión y no llama a la red", async () => {
    const { api, fetchImpl, onUnauthorized } = setup({ status: 200 }, null);
    await expect(api.getMe()).rejects.toBeInstanceOf(ApiError);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });
  it("otros errores no cierran la sesión", async () => {
    const { api, onUnauthorized } = setup({ status: 500, json: async () => ({ message: "Fallo" }) });
    await expect(api.getMe()).rejects.toMatchObject({ status: 500, message: "Fallo" });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
  it("envía el cuerpo como JSON", async () => {
    const { api, fetchImpl } = setup({ status: 200 });
    await api.request("POST", "/x", { a: 1 });
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.body).toBe('{"a":1}');
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });
});
