export type Handler = (method: string, path: string, body?: unknown) => unknown;
export const request = vi.fn<(method: string, path: string, body?: unknown) => Promise<unknown>>();

/** Cliente estable entre renders (los efectos dependen de su identidad). */
export const fakeApi = { request, getMe: vi.fn() };

export function setApi(handler: Handler) {
  request.mockReset();
  request.mockImplementation(async (m, p, b) => handler(m, p, b));
}

