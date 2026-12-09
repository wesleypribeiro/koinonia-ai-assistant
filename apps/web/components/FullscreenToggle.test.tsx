import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import FullscreenToggle from "./FullscreenToggle";

function setFullscreenElement(element: Element | null): void {
  Object.defineProperty(document, "fullscreenElement", {
    value: element,
    configurable: true,
  });
}

describe("FullscreenToggle", () => {
  beforeEach(() => {
    setFullscreenElement(null);
    document.documentElement.requestFullscreen = vi
      .fn()
      .mockResolvedValue(undefined);
    document.exitFullscreen = vi.fn().mockResolvedValue(undefined);
  });

  it("entra em tela cheia ao clicar", async () => {
    render(<FullscreenToggle />);
    const button = screen.getByRole("button", { name: "Entrar em tela cheia" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(button);
    expect(document.documentElement.requestFullscreen).toHaveBeenCalled();
  });

  it("sincroniza o estado com o evento fullscreenchange", async () => {
    render(<FullscreenToggle />);
    const button = screen.getByRole("button", { name: "Entrar em tela cheia" });
    fireEvent.click(button);
    setFullscreenElement(document.documentElement);
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    expect(
      screen.getByRole("button", { name: "Sair da tela cheia" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(button).toHaveTextContent("Sair da tela cheia");
  });

  it("sai da tela cheia ao clicar quando já está em tela cheia", async () => {
    setFullscreenElement(document.documentElement);
    render(<FullscreenToggle />);
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    const button = screen.getByRole("button", { name: "Sair da tela cheia" });
    fireEvent.click(button);
    expect(document.exitFullscreen).toHaveBeenCalled();
    setFullscreenElement(null);
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    expect(
      screen.getByRole("button", { name: "Entrar em tela cheia" }),
    ).toHaveAttribute("aria-pressed", "false");
  });
});
