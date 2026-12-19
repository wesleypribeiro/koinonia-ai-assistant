/**
 * Endereço do backend configurável na interface (change
 * versoes-fedora-android, tarefa 1.5).
 *
 * O endereço padrão continua sendo o `NEXT_PUBLIC_API_URL` (em geral
 * `http://localhost:8000`), mas o app ganha um campo para trocar o
 * endereço sem recompilar — o que o Android precisa (IP da rede local,
 * túnel ou VPN). O valor é salvo no `localStorage` deste navegador e
 * passa a valer nas próximas chamadas; limpar o campo restaura o
 * padrão. O endereço do backend é configuração pública, não segredo.
 */

"use client";

import { useState } from "react";
import {
  clearApiBaseUrl,
  config,
  getApiBaseUrl,
  setApiBaseUrl,
  isValidBackendUrl,
} from "@/lib/config";

type BackendUrlSettingsProps = {
  /** Chamado após salvar/restaurar: a página reconsulta status e lista. */
  onSaved?: () => void;
};

export default function BackendUrlSettings({
  onSaved,
}: BackendUrlSettingsProps) {
  const [apiUrl, setApiUrl] = useState(() => getApiBaseUrl());
  const [draft, setDraft] = useState(apiUrl);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleSave(): void {
    const trimmed = draft.trim();
    setMessage(null);
    if (trimmed && !isValidBackendUrl(trimmed)) {
      setError(
        "Endereço inválido — use HTTP ou HTTPS, sem credenciais, parâmetros ou fragmentos. Exemplo: http://192.168.1.10:8000.",
      );
      return;
    }
    const confirmed = trimmed ? setApiBaseUrl(trimmed) : clearApiBaseUrl();
    if (!confirmed) {
      setError(
        "Não foi possível confirmar a alteração no armazenamento local. Verifique o endereço e tente novamente.",
      );
      return;
    }
    const saved = trimmed
      ? trimmed.replace(/\/+$/, "")
      : config.NEXT_PUBLIC_API_URL;
    setApiUrl(saved);
    setDraft(saved);
    setMessage(
      trimmed
        ? `Endereço do backend salvo: ${saved}. As próximas chamadas usam este endereço.`
        : `Endereço do backend restaurado para o padrão (${saved}).`,
    );
    setError(null);
    onSaved?.();
  }

  return (
    <footer className="w-full max-w-2xl text-center">
      <p className="text-xs text-slate-400">
        Backend: <code>{apiUrl}</code>
      </p>
      <details className="mt-1 text-left text-sm">
        <summary className="cursor-pointer touch-manipulation text-center text-xs text-cyan-200/80 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300">
          Configurar endereço do backend
        </summary>
        <div className="mt-2 flex flex-col gap-2 rounded-lg border border-slate-700 bg-slate-900/60 p-3">
          <label htmlFor="backend-url" className="text-slate-200">
            Endereço do backend
          </label>
          <p className="text-xs text-slate-400">
            Use o IP do Fedora na mesma Wi-Fi (ex.: http://192.168.1.10:8000)
            para alcançar o backend de outro aparelho. Deixe em branco para
            voltar ao padrão.
          </p>
          <div className="flex w-full gap-2">
            <input
              id="backend-url"
              type="url"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="http://192.168.1.10:8000"
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-cyan-400/30 bg-slate-900 px-4 py-2 text-slate-100 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            />
            <button
              type="button"
              onClick={handleSave}
              className="min-h-11 shrink-0 cursor-pointer touch-manipulation rounded-lg bg-cyan-400 px-4 py-2 font-medium text-slate-950 transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            >
              Salvar
            </button>
          </div>
          {message !== null && (
            <p role="status" className="text-sm text-cyan-200">
              {message}
            </p>
          )}
          {error !== null && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}
        </div>
      </details>
    </footer>
  );
}
