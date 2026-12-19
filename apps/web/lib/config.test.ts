import { describe, expect, it, vi } from "vitest";
import { API_URL_STORAGE_KEY } from "./config";

describe("config", () => {
  it("usa o padrão http://localhost:8000 quando a variável não está definida", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    delete process.env.NEXT_PUBLIC_API_URL;
    const { config } = await import("./config");
    expect(config.NEXT_PUBLIC_API_URL).toBe("http://localhost:8000");
    vi.unstubAllEnvs();
  });

  it("usa a URL definida em NEXT_PUBLIC_API_URL", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:9000");
    const { config } = await import("./config");
    expect(config.NEXT_PUBLIC_API_URL).toBe("http://localhost:9000");
    vi.unstubAllEnvs();
  });

  it("rejeita uma URL inválida", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "não-é-uma-url");
    await expect(import("./config")).rejects.toThrow();
    vi.unstubAllEnvs();
  });

  it("usa o caminho padrão dos modelos de wake word", async () => {
    vi.resetModules();
    delete process.env.NEXT_PUBLIC_WAKE_WORD_MODEL_URL;
    const { config } = await import("./config");
    expect(config.NEXT_PUBLIC_WAKE_WORD_MODEL_URL).toBe("/wake-word");
  });

  it("usa o caminho de modelos configurado", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_WAKE_WORD_MODEL_URL", "/modelos/lili");
    const { config } = await import("./config");
    expect(config.NEXT_PUBLIC_WAKE_WORD_MODEL_URL).toBe("/modelos/lili");
    vi.unstubAllEnvs();
  });
});

describe("getApiBaseUrl", () => {
  it("usa o padrão sem endereço configurado", async () => {
    window.localStorage.clear();
    const { getApiBaseUrl } = await import("./config");
    expect(getApiBaseUrl()).toBe("http://localhost:8000");
  });

  it("usa o endereço configurado no lugar do padrão", async () => {
    window.localStorage.clear();
    const { getApiBaseUrl, setApiBaseUrl } = await import("./config");
    expect(setApiBaseUrl("http://192.168.1.10:8000")).toBe(true);
    expect(getApiBaseUrl()).toBe("http://192.168.1.10:8000");
  });

  it("ignora o endereço configurado quando é inválido", async () => {
    window.localStorage.clear();
    window.localStorage.setItem(API_URL_STORAGE_KEY, "não-é-uma-url");
    const { getApiBaseUrl } = await import("./config");
    expect(getApiBaseUrl()).toBe("http://localhost:8000");
  });

  it("rejeita URL inválida ao salvar", async () => {
    window.localStorage.clear();
    const { setApiBaseUrl, getApiBaseUrl } = await import("./config");
    expect(setApiBaseUrl("não-é-uma-url")).toBe(false);
    expect(getApiBaseUrl()).toBe("http://localhost:8000");
  });

  it("limpar restaura o padrão", async () => {
    window.localStorage.clear();
    const { clearApiBaseUrl, getApiBaseUrl, setApiBaseUrl } =
      await import("./config");
    setApiBaseUrl("http://192.168.1.10:8000");
    clearApiBaseUrl();
    expect(getApiBaseUrl()).toBe("http://localhost:8000");
  });
});

it.each([
  "ftp://example.org",
  "http://usuario:senha@example.org",
  "http://example.org/?token=teste",
  "http://example.org/#teste",
])("rejeita endereço impróprio %s", async (url) => {
  const { setApiBaseUrl } = await import("./config");
  expect(setApiBaseUrl(url)).toBe(false);
});
