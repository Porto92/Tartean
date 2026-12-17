import { act, renderHook } from "@testing-library/react";
import { useTheme } from "./useTheme";

function mockPrefersDark(dark: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: dark && q.includes("dark"), media: q, addEventListener() {}, removeEventListener() {} }));
}
afterEach(() => vi.unstubAllGlobals());

describe("tema", () => {
  it("respeta prefers-color-scheme por defecto", () => {
    mockPrefersDark(true);
    renderHook(() => useTheme());
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });
  it("el conmutador cambia data-theme y lo recuerda", () => {
    mockPrefersDark(false);
    const { result } = renderHook(() => useTheme());
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    act(() => result.current.toggle());
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(localStorage.getItem("tartean-theme")).toBe("dark");
  });
  it("lo guardado gana a la preferencia del sistema", () => {
    mockPrefersDark(true);
    localStorage.setItem("tartean-theme", "light");
    renderHook(() => useTheme());
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
  });
  it("no se rompe si localStorage falla", () => {
    mockPrefersDark(false);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("bloqueado"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("bloqueado"); });
    const { result } = renderHook(() => useTheme());
    expect(() => act(() => result.current.toggle())).not.toThrow();
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    vi.restoreAllMocks();
  });
});
