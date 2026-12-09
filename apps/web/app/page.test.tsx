import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Home from "./page";

describe("Home", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          status: "ok",
          service: "koinonia-ai-assistant",
          environment: "test",
          rvc: {
            available: true,
            reason: null,
            provider: "rvc-local",
            model: "Eric_Cartman_PTBR",
          },
        }),
      })),
    );
  });
  it("renderiza o título do projeto", async () => {
    render(<Home />);
    expect(
      screen.getByRole("heading", { name: "Koinonia AI Assistant" }),
    ).toBeInTheDocument();
    // Aguarda a consulta assíncrona do status do provedor terminar.
    await screen.findByText("rvc-local");
  });

  it("exibe a URL do backend configurada", async () => {
    render(<Home />);
    expect(
      screen.getByText("http://localhost:8000", { selector: "code" }),
    ).toBeInTheDocument();
    // Aguarda a consulta assíncrona do status do provedor terminar.
    await screen.findByText("rvc-local");
  });

  it("exibe o status do provedor de voz", async () => {
    render(<Home />);
    expect(await screen.findByText("rvc-local")).toBeInTheDocument();
    expect(screen.getByText("Eric_Cartman_PTBR")).toBeInTheDocument();
  });

  it("exibe o botão de tela cheia e a esfera da assistente", async () => {
    render(<Home />);
    expect(
      screen.getByRole("button", { name: "Entrar em tela cheia" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Esfera da assistente — em espera" }),
    ).toBeInTheDocument();
    // Aguarda a consulta assíncrona do status do provedor terminar.
    await screen.findByText("rvc-local");
  });

  it("oferece atalho para pular para a conversa", () => {
    render(<Home />);
    expect(
      screen.getByRole("link", { name: "Pular para a conversa" }),
    ).toHaveAttribute("href", "#conversa");
  });
});
