"use client";

import { useEffect, useRef } from "react";

/**
 * Esfera animada do console JARVIS (change jarvis-interface).
 *
 * A escala e o brilho do núcleo seguem o nível de áudio real medido
 * pelo pai (microfone enquanto grava, reprodução enquanto fala), lido
 * por `requestAnimationFrame` e escrito direto no DOM — sem re-render
 * do React a cada quadro. Sem áudio, a esfera fica estática no estado
 * base; com `prefers-reduced-motion`, a animação é desativada.
 */

export type OrbState = "idle" | "listening" | "processing" | "speaking";

const STATE_LABEL: Record<OrbState, string> = {
  idle: "Esfera da assistente — em espera",
  listening: "Esfera da assistente — ouvindo",
  processing: "Esfera da assistente — processando",
  speaking: "Esfera da assistente — falando",
};

/**
 * Mapeia o nível de áudio (0 a 1) para o estilo do núcleo da esfera.
 * Função pura, testável sem `requestAnimationFrame`.
 */
export function levelToOrbStyle(
  level: number,
  reducedMotion: boolean,
): { transform: string; boxShadow: string } {
  // Com movimento reduzido, o nível é ignorado: sempre o estado base.
  const clamped = reducedMotion ? 0 : Math.min(1, Math.max(0, level));
  const scale = 1 + clamped * 0.35;
  const glow = Math.round(24 + clamped * 56);
  const alpha = (0.35 + clamped * 0.45).toFixed(2);
  return {
    transform: `scale(${scale.toFixed(3)})`,
    boxShadow: `0 0 ${glow}px 4px rgba(34, 211, 238, ${alpha})`,
  };
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export default function AudioOrb({
  state,
  getLevel,
}: {
  state: OrbState;
  getLevel: () => number;
}) {
  const coreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const core = coreRef.current;
    if (core === null) {
      return;
    }
    const reduced = prefersReducedMotion();
    const apply = () => {
      const style = levelToOrbStyle(reduced ? 0 : getLevel(), reduced);
      core.style.transform = style.transform;
      core.style.boxShadow = style.boxShadow;
    };
    apply();
    if (reduced) {
      return;
    }
    let frame = requestAnimationFrame(function tick() {
      apply();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [getLevel, state]);

  return (
    <div
      role="img"
      aria-label={STATE_LABEL[state]}
      data-state={state}
      className="relative flex h-60 w-60 items-center justify-center sm:h-[min(30rem,44dvh)] sm:w-[min(30rem,44dvh)]"
    >
      <div
        aria-hidden="true"
        className="orb-ring absolute inset-0 rounded-full border border-dashed border-cyan-400/40"
      />
      <div
        aria-hidden="true"
        className={`absolute inset-6 rounded-full border border-cyan-400/25 ${
          state === "processing" ? "animate-pulse" : ""
        }`}
      />
      <div
        ref={coreRef}
        data-testid="audio-orb-core"
        aria-hidden="true"
        className="h-32 w-32 rounded-full bg-[radial-gradient(circle_at_35%_35%,#a5f3fc,#22d3ee_55%,#0e7490)] sm:h-44 sm:w-44"
      />
    </div>
  );
}
