"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { ApiError, fetchTasks, type TaskItem } from "@/lib/api";

/**
 * Painel somente leitura da lista local de tarefas (change
 * lista-local-tarefas, decisão 3).
 *
 * Escondido num menu hambúrguer no cabeçalho: o botão ☰ abre o menu,
 * o item "Lista de tarefas" (com a contagem de pendentes) expande a
 * lista dentro do próprio menu — nada da lista aparece no console,
 * para o avatar ficar em destaque (feedback de Wesley em 2026-12-17,
 * no celular). Aberta, mostra as pendentes (com vencimento primeiro, sem
 * vencimento por último) e as concluídas de hoje, riscadas.
 * Recarrega ao montar,
 * quando `refreshKey` muda (uma resposta do chat executou ação na
 * lista) e pelo botão "Atualizar". Ações continuam por voz/texto —
 * aqui não há botão de concluir nem apagar. No modo de gravação do
 * Reels o painel não é renderizado (quem decide é a página).
 *
 * Auditoria de acessibilidade (skills de design): região rotulada,
 * botões reais com alvo de 44px e foco visível, estado nunca só por
 * cor (vencida/concluída vão em texto), sem animação (nada a reduzir
 * em `prefers-reduced-motion`), títulos longos quebram sem rolagem
 * horizontal e a lista rola na vertical dentro do painel.
 */

type TaskListPanelProps = {
  /** Muda quando uma ação na lista é executada: recarrega o painel. */
  refreshKey?: number;
};

const TIME_ZONE = "America/Sao_Paulo";

const dueFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TIME_ZONE,
});

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: TIME_ZONE,
});

function isToday(iso: string | null, now: Date): boolean {
  if (iso === null) {
    return false;
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  return dayFormatter.format(parsed) === dayFormatter.format(now);
}

function visibleTasks(tasks: TaskItem[], now: Date): TaskItem[] {
  const pending = tasks
    .filter((task) => !task.concluida)
    .sort((a, b) => {
      if (a.vencimento === null && b.vencimento === null) {
        return a.criadaEm.localeCompare(b.criadaEm);
      }
      if (a.vencimento === null) return 1;
      if (b.vencimento === null) return -1;
      return a.vencimento.localeCompare(b.vencimento);
    });
  const completedToday = tasks.filter(
    (task) => task.concluida && isToday(task.concluidaEm, now),
  );
  return [...pending, ...completedToday];
}

export default function TaskListPanel({ refreshKey = 0 }: TaskListPanelProps) {
  const [tasks, setTasks] = useState<TaskItem[] | null>(null);
  // "Agora" do carregamento (para vencida/concluída hoje). Fica no
  // estado, preenchido na busca assíncrona: ler a hora atual durante
  // o render quebra o prerender do Next 16.
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const listId = useId();

  const loadTasks = useCallback(async () => {
    try {
      const loaded = await fetchTasks();
      setTasks(loaded);
      setLoadedAt(new Date());
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível carregar a lista de tarefas.",
      );
    }
  }, []);

  // Carrega ao montar e recarrega quando uma ação muda a lista
  // (`refreshKey`). O estado só muda na continuação assíncrona.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- busca de dados; o estado só muda após a resposta
    void loadTasks();
  }, [loadTasks, refreshKey]);

  const now = loadedAt ?? new Date(0);
  const visible =
    tasks === null || loadedAt === null ? [] : visibleTasks(tasks, loadedAt);
  const pendingCount =
    tasks === null ? 0 : tasks.filter((task) => !task.concluida).length;

  const countText =
    pendingCount === 0
      ? "nenhuma pendente"
      : pendingCount === 1
        ? "1 pendente"
        : `${pendingCount} pendentes`;

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    setListOpen(false);
  }, []);

  // Fecha o menu com Esc enquanto ele está aberto.
  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen, closeMenu]);

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Menu"
        aria-haspopup="true"
        aria-expanded={menuOpen}
        aria-controls={listId}
        onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
        className="flex min-h-11 min-w-11 cursor-pointer touch-manipulation items-center justify-center rounded-lg border border-cyan-400/30 px-2 py-2 text-cyan-100 transition-colors hover:border-cyan-400/60 hover:bg-cyan-400/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none"
      >
        <svg
          aria-hidden="true"
          className="h-6 w-6"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M3 5h14M3 10h14M3 15h14" strokeLinecap="round" />
        </svg>
      </button>

      {menuOpen && (
        <>
          <div
            aria-hidden="true"
            className="fixed inset-0 z-10"
            onClick={closeMenu}
          />
          <div
            id={listId}
            className="absolute right-0 top-[calc(100%+0.5rem)] z-20 w-[min(26rem,calc(100vw-2rem))] rounded-lg border border-cyan-400/25 bg-[#0a1220] p-1 shadow-lg shadow-black/50"
          >
            <button
              type="button"
              aria-expanded={listOpen}
              aria-label={
                tasks === null
                  ? "Lista de tarefas"
                  : `Lista de tarefas, ${countText}`
              }
              onClick={() => setListOpen((value) => !value)}
              className="flex min-h-11 w-full cursor-pointer touch-manipulation items-center gap-x-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-cyan-400/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none"
            >
              <svg
                aria-hidden="true"
                className="h-5 w-5 shrink-0 text-cyan-100"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M7 5h10M7 10h10M7 15h10" strokeLinecap="round" />
                <path
                  d="m2.5 5 1 1 2-2M2.5 10l1 1 2-2M2.5 15l1 1 2-2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="font-medium text-slate-100">
                Lista de tarefas
              </span>
              {tasks !== null && pendingCount > 0 && (
                <span
                  aria-hidden="true"
                  className="rounded-full bg-cyan-400/20 px-1.5 text-xs font-semibold text-cyan-50 tabular-nums"
                >
                  {pendingCount}
                </span>
              )}
              <svg
                aria-hidden="true"
                className="ml-auto h-5 w-5 shrink-0 text-cyan-100"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  d={listOpen ? "M5 12l5-5 5 5" : "M5 8l5 5 5-5"}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            {listOpen && (
              <section aria-label="Lista de tarefas" className="px-3 pb-2">
                {tasks === null && error === null && (
                  <p role="status" className="py-1 text-sm text-slate-300">
                    Carregando a lista…
                  </p>
                )}
                {error !== null && (
                  <p role="alert" className="py-1 text-sm text-red-300">
                    Não foi possível carregar a lista: {error}
                  </p>
                )}
                {tasks !== null && visible.length === 0 && (
                  <p className="py-1 text-sm text-slate-300">
                    Nenhuma tarefa pendente. Peça por voz ou texto: “Lili,
                    adiciona comprar leite”.
                  </p>
                )}
                {visible.length > 0 && (
                  <ul
                    aria-label="Tarefas pendentes e concluídas de hoje"
                    className="max-h-64 overflow-y-auto pr-1"
                  >
                    {visible.map((task) => {
                      const due =
                        task.vencimento === null
                          ? null
                          : new Date(task.vencimento);
                      const overdue =
                        !task.concluida &&
                        due !== null &&
                        !Number.isNaN(due.getTime()) &&
                        due.getTime() < now.getTime();
                      return (
                        <li
                          key={task.id}
                          className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-slate-800 py-1.5 text-sm last:border-b-0"
                        >
                          <span
                            className={
                              task.concluida
                                ? "min-w-0 break-words text-slate-400 line-through"
                                : "min-w-0 break-words text-slate-100"
                            }
                          >
                            {task.titulo}
                          </span>
                          {due !== null && !Number.isNaN(due.getTime()) && (
                            <span className="text-slate-300 tabular-nums">
                              {dueFormatter.format(due)}
                            </span>
                          )}
                          {overdue && (
                            <span className="font-medium text-amber-300">
                              vencida
                            </span>
                          )}
                          {task.concluida && (
                            <span className="text-slate-300">
                              concluída hoje
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => void loadTasks()}
                    className="min-h-11 min-w-11 cursor-pointer touch-manipulation rounded-lg border border-cyan-400/30 px-3 py-1 text-sm text-cyan-100 transition-colors hover:bg-cyan-400/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none"
                  >
                    Atualizar
                  </button>
                </div>
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}
