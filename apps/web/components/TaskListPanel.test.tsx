import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TaskListPanel from "./TaskListPanel";

/**
 * Painel somente leitura da lista local (change lista-local-tarefas).
 * A rede é falsa: nenhum teste chama o backend de verdade.
 */

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    json: async () => body,
    blob: async () => new Blob(["FAKE"], { type: "audio/mpeg" }),
  } as Response;
}

function todayIso(hour: number): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(now);
  return `${parts}T${String(hour).padStart(2, "0")}:00:00-03:00`;
}

const TAREFAS = [
  {
    id: "t-1",
    titulo: "comprar leite",
    vencimento: null,
    concluida: false,
    criada_em: todayIso(8),
    concluida_em: null,
  },
  {
    id: "t-2",
    titulo: "dentista",
    vencimento: "2026-12-18T14:00:00-03:00",
    concluida: false,
    criada_em: todayIso(8),
    concluida_em: null,
  },
  {
    id: "t-3",
    titulo: "pagar a conta",
    vencimento: null,
    concluida: true,
    criada_em: todayIso(8),
    concluida_em: todayIso(9),
  },
  {
    id: "t-4",
    titulo: "concluída antiga",
    vencimento: null,
    concluida: true,
    criada_em: "2026-12-01T08:00:00-03:00",
    concluida_em: "2026-12-01T09:00:00-03:00",
  },
];

function abrirPainel() {
  fireEvent.click(screen.getByRole("button", { name: /Lista de tarefas/ }));
}

describe("TaskListPanel", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("carrega e mostra pendentes e concluídas de hoje", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ tarefas: TAREFAS }));
    render(<TaskListPanel />);
    // Escondido no botão do cabeçalho: só ele aparece, com a contagem
    // no nome acessível; a lista abre no toque.
    expect(
      await screen.findByRole("button", {
        name: "Lista de tarefas, 2 pendentes",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("comprar leite")).not.toBeInTheDocument();
    abrirPainel();
    expect(await screen.findByText("comprar leite")).toBeInTheDocument();
    expect(screen.getByText("dentista")).toBeInTheDocument();
    expect(screen.getByText("18/12, 14:00")).toBeInTheDocument();
    expect(screen.getByText("pagar a conta")).toBeInTheDocument();
    expect(screen.getByText("concluída hoje")).toBeInTheDocument();
    // Concluída de outro dia não aparece no painel.
    expect(screen.queryByText("concluída antiga")).not.toBeInTheDocument();
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      "http://localhost:8000/tasks",
    );
  });

  it("mostra o estado vazio com o exemplo de comando", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ tarefas: [] }));
    render(<TaskListPanel />);
    expect(
      await screen.findByRole("button", {
        name: "Lista de tarefas, nenhuma pendente",
      }),
    ).toBeInTheDocument();
    abrirPainel();
    expect(
      await screen.findByText(/Nenhuma tarefa pendente/),
    ).toBeInTheDocument();
  });

  it("recarrega quando refreshKey muda (ação executada no chat)", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ tarefas: [] }))
      .mockResolvedValue(jsonResponse({ tarefas: TAREFAS }));
    const { rerender } = render(<TaskListPanel refreshKey={0} />);
    await screen.findByRole("button", {
      name: "Lista de tarefas, nenhuma pendente",
    });
    rerender(<TaskListPanel refreshKey={1} />);
    // A contagem no botão acompanha a ação executada no chat, mesmo
    // com o painel fechado.
    expect(
      await screen.findByRole("button", {
        name: "Lista de tarefas, 2 pendentes",
      }),
    ).toBeInTheDocument();
    abrirPainel();
    expect(await screen.findByText("comprar leite")).toBeInTheDocument();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
  });

  it("começa escondido no botão e abre/fecha como menu", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ tarefas: TAREFAS }));
    render(<TaskListPanel />);
    const toggle = await screen.findByRole("button", {
      name: "Lista de tarefas, 2 pendentes",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("comprar leite")).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByText("comprar leite")).toBeInTheDocument();
    // Fecha pelo botão Fechar, pelo Esc e pelo próprio botão.
    fireEvent.click(
      screen.getByRole("button", { name: "Fechar lista de tarefas" }),
    );
    expect(screen.queryByText("comprar leite")).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(await screen.findByText("comprar leite")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("comprar leite")).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(await screen.findByText("comprar leite")).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("comprar leite")).not.toBeInTheDocument();
  });

  it("mostra erro explícito quando o backend falha", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ detail: "backend fora do ar" }, 503),
    );
    render(<TaskListPanel />);
    abrirPainel();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível carregar a lista: backend fora do ar",
    );
  });

  it("botões têm alvo de toque de 44px", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ tarefas: [] }));
    render(<TaskListPanel />);
    const toggle = await screen.findByRole("button", {
      name: "Lista de tarefas, nenhuma pendente",
    });
    expect(toggle).toHaveClass("min-h-11");
    abrirPainel();
    const atualizar = screen.getByRole("button", { name: "Atualizar" });
    expect(atualizar).toHaveClass("min-h-11");
    expect(atualizar).toHaveClass("min-w-11");
  });
});
