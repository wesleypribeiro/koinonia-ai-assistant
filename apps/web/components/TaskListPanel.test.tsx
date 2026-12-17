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

function abrirMenu() {
  fireEvent.click(screen.getByRole("button", { name: "Menu" }));
}

function abrirPainel() {
  abrirMenu();
  fireEvent.click(screen.getByRole("button", { name: /Lista de tarefas/ }));
}

describe("TaskListPanel", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("carrega e mostra pendentes e concluídas de hoje", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ tarefas: TAREFAS }));
    render(<TaskListPanel />);
    // Escondido no menu hambúrguer: nada da lista aparece no console;
    // a contagem vai no item do menu.
    expect(
      await screen.findByRole("button", { name: "Menu" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("comprar leite")).not.toBeInTheDocument();
    abrirMenu();
    expect(
      await screen.findByRole("button", {
        name: "Lista de tarefas, 2 pendentes",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("comprar leite")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Lista de tarefas/ }));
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
    abrirMenu();
    expect(
      await screen.findByRole("button", {
        name: "Lista de tarefas, nenhuma pendente",
      }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Lista de tarefas/ }));
    expect(
      await screen.findByText(/Nenhuma tarefa pendente/),
    ).toBeInTheDocument();
  });

  it("recarrega quando refreshKey muda (ação executada no chat)", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ tarefas: [] }))
      .mockResolvedValue(jsonResponse({ tarefas: TAREFAS }));
    const { rerender } = render(<TaskListPanel refreshKey={0} />);
    abrirMenu();
    expect(
      await screen.findByRole("button", {
        name: "Lista de tarefas, nenhuma pendente",
      }),
    ).toBeInTheDocument();
    rerender(<TaskListPanel refreshKey={1} />);
    // A contagem no item do menu acompanha a ação executada no chat.
    expect(
      await screen.findByRole("button", {
        name: "Lista de tarefas, 2 pendentes",
      }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Lista de tarefas/ }));
    expect(await screen.findByText("comprar leite")).toBeInTheDocument();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
  });

  it("começa escondido no hambúrguer e abre/fecha pelo menu", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ tarefas: TAREFAS }));
    render(<TaskListPanel />);
    const hamburger = await screen.findByRole("button", { name: "Menu" });
    expect(hamburger).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("button", { name: /Lista de tarefas/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(hamburger);
    expect(hamburger).toHaveAttribute("aria-expanded", "true");
    const item = screen.getByRole("button", {
      name: "Lista de tarefas, 2 pendentes",
    });
    expect(item).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("comprar leite")).not.toBeInTheDocument();
    fireEvent.click(item);
    expect(item).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByText("comprar leite")).toBeInTheDocument();
    // Esc fecha o menu inteiro; o hambúrguer também.
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("comprar leite")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Lista de tarefas/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(hamburger);
    fireEvent.click(hamburger);
    expect(hamburger).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("button", { name: /Lista de tarefas/ }),
    ).not.toBeInTheDocument();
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
    const toggle = await screen.findByRole("button", { name: "Menu" });
    expect(toggle).toHaveClass("min-h-11");
    expect(toggle).toHaveClass("min-w-11");
    abrirPainel();
    const atualizar = screen.getByRole("button", { name: "Atualizar" });
    expect(atualizar).toHaveClass("min-h-11");
    expect(atualizar).toHaveClass("min-w-11");
  });
});
