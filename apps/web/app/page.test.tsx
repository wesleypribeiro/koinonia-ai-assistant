import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Home from "./page";

/**
 * Sem o `.glb` real (e sem WebGL em jsdom), o loader falha e o console
 * volta para a esfera — o caminho do avatar é testado em
 * `LiliAvatar.test.tsx`.
 */
vi.mock("@/lib/avatar-loader", () => ({
  getAvatarModelUrl: () => "/avatar/lili.glb",
  loadAvatarModel: vi.fn().mockRejectedValue(new Error("modelo ausente")),
}));

describe("Home", () => {
  beforeEach(() => {
    document.documentElement.requestFullscreen = vi
      .fn()
      .mockResolvedValue(undefined);
    document.exitFullscreen = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: Parameters<typeof fetch>[0]) => ({
        ok: true,
        status: 200,
        json: async () =>
          String(url).endsWith("/tasks")
            ? { tarefas: [] }
            : {
                status: "ok",
                service: "koinonia-ai-assistant",
                environment: "test",
                rvc: {
                  available: true,
                  reason: null,
                  provider: "rvc-local",
                  model: "Eric_Cartman_PTBR",
                },
              },
      })),
    );
  });
  it("renderiza o título da assistente", async () => {
    render(<Home />);
    expect(
      screen.getByRole("heading", { name: "Lili AI" }),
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
    // Sem o modelo, o avatar falha e o console volta para a esfera.
    expect(
      await screen.findByRole("img", {
        name: "Esfera da assistente — em espera",
      }),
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

  it("exibe o botão de gravação do Reels fora do modo de gravação", async () => {
    render(<Home />);
    expect(
      screen.getByRole("button", { name: "Gravar Reels" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByText("Gravando")).not.toBeInTheDocument();
    await screen.findByText("rvc-local");
  });

  it("modo de gravação esconde os elementos técnicos e enquadra em 9:16", async () => {
    render(<Home />);
    await screen.findByText("rvc-local");
    fireEvent.click(screen.getByRole("button", { name: "Gravar Reels" }));
    expect(document.documentElement.requestFullscreen).toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Parar gravação" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Gravando")).toBeInTheDocument();
    // Faixa de status, botão da lista, rodapé e botão de tela
    // cheia somem da tela.
    expect(screen.queryByText("rvc-local")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Lista de tarefas/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("http://localhost:8000", { selector: "code" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Entrar em tela cheia" }),
    ).not.toBeInTheDocument();
    // O título continua visível e o console ganha o enquadramento 9:16.
    expect(
      screen.getByRole("heading", { name: "Lili AI" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveClass(
      "max-w-[calc(100dvh_*_9_/_16)]",
    );
    // O painel de demonstração aparece em modo de gravação.
    expect(
      screen.getByRole("region", {
        name: "Sugestões para a demonstração",
      }),
    ).toBeInTheDocument();
  });

  it("lista de tarefas escondida no botão do cabeçalho fora da gravação", async () => {
    render(<Home />);
    // Só o botão aparece; o painel abre ao tocar.
    expect(
      await screen.findByRole("button", { name: /Lista de tarefas/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Lista de tarefas" }),
    ).not.toBeInTheDocument();
    await screen.findByText("rvc-local");
  });

  it("desativar a gravação restaura a interface e sai da tela cheia", async () => {
    render(<Home />);
    await screen.findByText("rvc-local");
    fireEvent.click(screen.getByRole("button", { name: "Gravar Reels" }));
    fireEvent.click(screen.getByRole("button", { name: "Parar gravação" }));
    expect(document.exitFullscreen).toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Gravar Reels" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByText("Gravando")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Entrar em tela cheia" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("http://localhost:8000", { selector: "code" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).not.toHaveClass(
      "max-w-[calc(100dvh_*_9_/_16)]",
    );
  });
});
