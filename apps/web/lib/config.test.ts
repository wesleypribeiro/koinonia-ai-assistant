import { describe, expect, it, vi } from "vitest";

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
});
