"use client";

import { useCallback, useEffect, useState } from "react";
import { backendNetworkError } from "@/lib/config";
import { ApiError, fetchHealthStatus, type HealthStatus } from "@/lib/api";

/**
 * Faixa de status do provedor de voz (change voice-provider-selection,
 * formato compacto na change jarvis-interface).
 *
 * Consulta o `GET /health` ao montar e exibe o provedor ativo, o
 * modelo carregado e a disponibilidade, com o motivo explícito quando
 * indisponível e o motivo do fallback quando o provedor local assumiu
 * no lugar do principal. A atualização é manual (botão "Atualizar") e
 * também acontece quando `refreshKey` muda — a página o incrementa ao
 * salvar um novo endereço de backend, para o erro antigo não ficar na
 * tela (confundiu na verificação do Android em 2026-12-17). Não há
 * polling automático, porque o estado do provedor só muda quando o
 * backend reinicia ou a configuração muda.
 */

type ProviderStatusProps = {
  /** Muda quando o endereço do backend é salvo: reconsulta o /health. */
  refreshKey?: number;
};

type LoadState = "loading" | "ready" | "error";

export default function ProviderStatus({
  refreshKey = 0,
}: ProviderStatusProps) {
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
          : err instanceof TypeError
            ? backendNetworkError()
            : "Não foi possível consultar o backend.",
      );
      setLoadState("error");
    }
  }, []);

  // Busca inicial ao montar: a tela de status precisa consultar o
  // /health ao carregar (spec). A atualização de estado acontece só
  // na continuação assíncrona da busca, nunca de forma síncrona.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- busca de dados ao montar e ao trocar o endereço; o estado só muda após a resposta
    void loadStatus();
  }, [loadStatus, refreshKey]);

  async function handleRefresh(): Promise<void> {
    setError(null);
    setLoadState("loading");
    await loadStatus();
  }

  return (
    <section
      aria-label="Status do provedor de voz"
      className="w-full max-w-2xl rounded-lg border border-cyan-400/25 bg-slate-900/60 px-4 py-2"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <h2 className="font-semibold text-slate-100">Voz personalizada</h2>

        {loadState === "loading" && (
          <p role="status" className="text-slate-400">
            Verificando provedor de voz…
          </p>
        )}

        {loadState === "error" && (
          <p role="alert" className="text-red-400">
            Backend indisponível: {error}
          </p>
        )}

        {loadState === "ready" && health !== null && (
          <>
            <span className="text-slate-400">
              <span className="font-medium text-slate-100">Provedor:</span>{" "}
              <span>{health.rvc.provider ?? "não configurado"}</span>
            </span>
            <span className="text-slate-400">
              <span className="font-medium text-slate-100">Modelo:</span>{" "}
              <span>{health.rvc.model ?? "nenhum modelo carregado"}</span>
            </span>
            <span className="text-slate-400">
              <span className="font-medium text-slate-100">
                Disponibilidade:
              </span>{" "}
              <span>
                {health.rvc.available ? "disponível" : "indisponível"}
              </span>
              {!health.rvc.available && health.rvc.reason !== null && (
                <> — {health.rvc.reason}</>
              )}
            </span>
            {health.rvc.fallbackReason !== null && (
              <span className="text-amber-300">
                <span className="font-medium text-amber-200">Fallback:</span>{" "}
                <span>{health.rvc.fallbackReason}</span>
              </span>
            )}
          </>
        )}

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={loadState === "loading"}
          className="ml-auto min-h-11 cursor-pointer touch-manipulation rounded-lg border border-cyan-400/30 px-3 py-1 text-sm text-cyan-100 transition-colors hover:bg-cyan-400/10 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
        >
          Atualizar
        </button>
      </div>
    </section>
  );
}
