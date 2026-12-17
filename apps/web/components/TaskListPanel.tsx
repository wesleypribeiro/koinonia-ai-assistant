"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { ApiError, fetchTasks, type TaskItem } from "@/lib/api";

/**
 * Painel somente leitura da lista local de tarefas (change
 * lista-local-tarefas, decisão 3).
 *
 * Fechado por padrão, como um menu: uma barra fina com o título e a
 * contagem de pendentes, que expande ao tocar — assim o avatar fica
 * em destaque no console (feedback de Wesley em 2026-12-17, no
 * celular). Aberto, mostra as pendentes (com vencimento primeiro,
 * sem vencimento por último) e as concluídas de hoje, riscadas.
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
  const [expanded, setExpanded] = useState(false);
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

  return (
    <section
      aria-label="Lista de tarefas"
      className="w-full max-w-2xl rounded-lg border border-cyan-400/25 bg-slate-900/60 p-1"
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={listId}
        onClick={() => setExpanded((value) => !value)}
        className="flex min-h-11 w-full cursor-pointer touch-manipulation items-center gap-x-3 rounded-md px-3 py-1 text-left transition-colors hover:bg-cyan-400/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none"
      >
        <span className="font-semibold text-slate-100">Lista de tarefas</span>
        {tasks !== null && (
          <span className="text-sm text-slate-300">{countText}</span>
        )}
        {tasks === null && error !== null && (
          <span className="text-sm text-red-300">indisponível</span>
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
            d={expanded ? "M5 12l5-5 5 5" : "M5 8l5 5 5-5"}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {expanded && (
        <div id={listId} className="px-3 pb-2">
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
              Nenhuma tarefa pendente. Peça por voz ou texto: “Lili, adiciona
              comprar leite”.
            </p>
          )}
          {visible.length > 0 && (
            <ul
              aria-label="Tarefas pendentes e concluídas de hoje"
              className="max-h-36 overflow-y-auto pr-1 sm:max-h-44"
            >
              {visible.map((task) => {
                const due =
                  task.vencimento === null ? null : new Date(task.vencimento);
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
                      <span className="text-slate-300">concluída hoje</span>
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
        </div>
      )}
    </section>
  );
}
