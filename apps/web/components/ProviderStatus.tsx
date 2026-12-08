"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, fetchHealthStatus, type HealthStatus } from "@/lib/api";

/**
 * Tela de status do provedor de voz (change voice-provider-selection).
 *
 * Consulta o `GET /health` ao montar e exibe o provedor local, o
 * modelo carregado e a disponibilidade, com o motivo explícito quando
 * indisponível. A atualização é manual (botão "Atualizar"); não há
 * polling automático, porque o estado do provedor só muda quando o
 * backend reinicia ou a configuração muda.
 */

type LoadState = "loading" | "ready" | "error";

export default function ProviderStatus() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const status = await fetchHealthStatus();
      setHealth(status);
      setLoadState("ready");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível consultar o backend.",
      );
      setLoadState("error");
    }
  }, []);

  // Busca inicial ao montar: a tela de status precisa consultar o
  // /health ao carregar (spec). A atualização de estado acontece só
  // na continuação assíncrona da busca, nunca de forma síncrona.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- busca de dados ao montar; o estado só muda após a resposta
    void loadStatus();
  }, [loadStatus]);

  async function handleRefresh(): Promise<void> {
    setError(null);
    setLoadState("loading");
    await loadStatus();
  }

  return (
    <section
      aria-label="Status do provedor de voz"
      className="w-full max-w-2xl rounded-lg border border-zinc-300 bg-white px-4 py-3 dark:border-zinc-700 dark:bg-zinc-900"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Voz personalizada
        </h2>
        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={loadState === "loading"}
          className="rounded-lg border border-zinc-300 px-3 py-1 text-sm disabled:opacity-50 dark:border-zinc-700"
        >
          Atualizar
        </button>
      </div>

      {loadState === "loading" && (
        <p role="status" className="mt-2 text-sm text-zinc-500">
          Verificando provedor de voz…
        </p>
      )}

      {loadState === "error" && (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          Backend indisponível: {error}
        </p>
      )}

      {loadState === "ready" && health !== null && (
        <dl className="mt-2 flex flex-col gap-1 text-sm text-zinc-600 dark:text-zinc-400">
          <div className="flex gap-2">
            <dt className="font-medium text-zinc-900 dark:text-zinc-100">
              Provedor:
            </dt>
            <dd>{health.rvc.provider ?? "não configurado"}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="font-medium text-zinc-900 dark:text-zinc-100">
              Modelo:
            </dt>
            <dd>{health.rvc.model ?? "nenhum modelo carregado"}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="font-medium text-zinc-900 dark:text-zinc-100">
              Disponibilidade:
            </dt>
            <dd>
              {health.rvc.available ? "disponível" : "indisponível"}
              {!health.rvc.available && health.rvc.reason !== null && (
                <> — {health.rvc.reason}</>
              )}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}
