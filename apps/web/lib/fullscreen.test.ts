import { describe, expect, it, vi } from "vitest";
import { enterFullscreen, exitFullscreen } from "./fullscreen";

describe("fullscreen", () => {
  it("entra em tela cheia quando a API existe", async () => {
    document.documentElement.requestFullscreen = vi
      .fn()
      .mockResolvedValue(undefined);
    await enterFullscreen();
    expect(document.documentElement.requestFullscreen).toHaveBeenCalled();
  });

  it("não quebra quando a API não existe", async () => {
    // @ts-expect-error jsdom não implementa a Fullscreen API por padrão
    document.documentElement.requestFullscreen = undefined;
    // @ts-expect-error idem
    document.exitFullscreen = undefined;
    await expect(enterFullscreen()).resolves.toBeUndefined();
    await expect(exitFullscreen()).resolves.toBeUndefined();
  });

  it("silencia a falha da chamada sem quebrar", async () => {
    document.documentElement.requestFullscreen = vi
      .fn()
      .mockRejectedValue(new Error("sem gesto do usuário"));
    document.exitFullscreen = vi
      .fn()
      .mockRejectedValue(new Error("sem gesto do usuário"));
    await expect(enterFullscreen()).resolves.toBeUndefined();
    await expect(exitFullscreen()).resolves.toBeUndefined();
  });

  it("sai da tela cheia quando a API existe", async () => {
    document.exitFullscreen = vi.fn().mockResolvedValue(undefined);
    await exitFullscreen();
    expect(document.exitFullscreen).toHaveBeenCalled();
  });
});
