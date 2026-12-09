"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Botão de modo tela cheia (change jarvis-interface).
 *
 * Alterna a Fullscreen API do navegador e sincroniza o estado com o
 * evento `fullscreenchange` — sair com o Esc do navegador atualiza o
 * botão. As chamadas são guardadas para não quebrar onde a API não
 * existe; entrar em tela cheia pode falhar sem gesto do usuário.
 */

export default function FullscreenToggle() {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggle = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        if (typeof document.exitFullscreen === "function") {
          await document.exitFullscreen();
        }
        return;
      }
      if (typeof document.documentElement.requestFullscreen === "function") {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // A falha (ex.: sem gesto do usuário) não quebra a página; o
      // estado continua sincronizado pelo evento fullscreenchange.
    }
  }, []);

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      aria-pressed={isFullscreen}
      aria-label={isFullscreen ? "Sair da tela cheia" : "Entrar em tela cheia"}
      className="flex min-h-11 min-w-11 cursor-pointer touch-manipulation items-center gap-2 rounded-lg border border-cyan-400/30 px-3 py-2 text-sm text-cyan-100 transition-colors hover:border-cyan-400/60 hover:bg-cyan-400/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
      >
        {isFullscreen ? (
          <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
        ) : (
          <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
        )}
      </svg>
      {isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
    </button>
  );
}
