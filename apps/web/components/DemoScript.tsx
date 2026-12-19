"use client";

import { DEMO_SUGGESTIONS } from "@/lib/demo-script";

type DemoScriptProps = {
  disabled?: boolean;
  onSelect: (text: string) => void;
};

/**
 * Painel de demonstração para o Reels (change reels-recording).
 *
 * Só é renderizado em modo de gravação. Cada sugestão é um botão que
 * envia a fala pela conversa normal — o clique não preenche o campo,
 * envia direto, que é o gesto que a gravação precisa. Os botões ficam
 * desativados enquanto a conversa está ocupada.
 */

export default function DemoScript({
  disabled = false,
  onSelect,
}: DemoScriptProps) {
  return (
    <section
      aria-label="Sugestões para a demonstração"
      className="max-h-[20dvh] w-full shrink-0 overflow-y-auto rounded-lg border border-cyan-400/25 bg-slate-900/60 px-4 py-3"
    >
      <h2 className="mb-2 text-sm font-medium text-slate-400">
        Sugestões para a demonstração
      </h2>
      <ul className="flex flex-wrap gap-2">
        {DEMO_SUGGESTIONS.map((suggestion) => (
          <li key={suggestion}>
            <button
              type="button"
              onClick={() => onSelect(suggestion)}
              disabled={disabled}
              className="min-h-11 cursor-pointer touch-manipulation rounded-lg border border-cyan-400/30 px-3 py-2 text-left text-sm text-cyan-100 transition-colors hover:bg-cyan-400/10 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            >
              {suggestion}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
