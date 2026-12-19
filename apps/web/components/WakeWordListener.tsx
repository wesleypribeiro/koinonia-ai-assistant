/**
 * Escuta por palavra de ativação (change versoes-fedora-android).
 *
 * Estados: `ouvindo` (escutando a palavra "Lili") | `ativada` (palavra
 * detectada, captando o pedido) | `conversando` (o fluxo de conversa
 * já em andamento) | `inativa` (escuta desligada). O estado é sempre
 * texto — nunca só cor ou animação — e é anunciado por `role="status"`.
 *
 * Ao detectar "Lili", o componente chama `onWakeWord`, que inicia a
 * gravação por voz existente; a detecção é pausada enquanto a conversa
 * não está em espera (gravando, processando ou falando), para a voz da
 * assistente não reativar a escuta. Se nada for dito em ~8 s após a
 * ativação (sem voz no microfone), `onActivationTimeout` cancela a
 * gravação sem chamar o backend e a escuta volta para `ouvindo`.
 * Desligada, a escuta para o motor e libera o microfone.
 *
 * Com `prefers-reduced-motion`, nada muda: o indicador é texto e a
 * escuta funciona igual.
 */

"use client";

import { useEffect, useRef, useState } from "react";
import { syncListening } from "@/lib/listening-shell";
import type { WakeWordEngine } from "@/lib/wake-word";

export type WakeWordListenerState =
  "ouvindo" | "ativada" | "conversando" | "inativa";

export type ConversationStatus =
  "idle" | "listening" | "processing" | "speaking";

const STATE_LABEL: Record<WakeWordListenerState, string> = {
  ouvindo: "Ouvindo por “Lili…”",
  ativada: "Ouvindo você…",
  conversando: "Conversando…",
  inativa: "Escuta desligada",
};

/** Nível de áudio acima do qual há voz no microfone (RMS 0–1). */
const VOICE_LEVEL = 0.025;

/** Intervalo de verificação de voz durante a ativação, em ms. */
const VOICE_CHECK_MS = 100;
const END_PAUSE_MS = 1300;
const MAX_RECORDING_MS = 60000;

export type WakeWordListenerProps = {
  /** Motor de wake word (null desativa o componente). */
  engine: WakeWordEngine | null;
  /** Estado atual da conversa (o mesmo do `ChatConversation`). */
  conversationStatus: ConversationStatus;
  /** Chamado ao detectar a palavra: inicia a gravação por voz. */
  onWakeWord: () => void;
  /** Chamado quando nada é dito após a ativação: cancela a gravação. */
  onActivationTimeout: () => void;
  onSpeechEnd?: () => void;
  /** Nível de áudio do microfone (0–1), para detectar silêncio. */
  getAudioLevel?: () => number;
  /** Silêncio após a ativação até voltar a ouvir, em ms (padrão: 8000). */
  silenceTimeoutMs?: number;
};

export default function WakeWordListener({
  engine,
  conversationStatus,
  onWakeWord,
  onActivationTimeout,
  onSpeechEnd,
  getAudioLevel,
  silenceTimeoutMs = 8000,
}: WakeWordListenerProps) {
  const [enabled, setEnabled] = useState(false);
  const [activated, setActivated] = useState(false);
  const [unavailableReason, setUnavailableReason] = useState<string | null>(
    null,
  );
  const previousStatusRef = useRef<ConversationStatus>(conversationStatus);
  const speechEndRef = useRef(onSpeechEnd);
  // Os callbacks do pai mudam a cada render (o `startRecording` da
  // conversa não é memoizado); guardá-los numa ref evita que a
  // assinatura da detecção seja refeita a cada render.
  const onWakeWordRef = useRef(onWakeWord);
  const onActivationTimeoutRef = useRef(onActivationTimeout);
  useEffect(() => {
    speechEndRef.current = onSpeechEnd;
    onWakeWordRef.current = onWakeWord;
    onActivationTimeoutRef.current = onActivationTimeout;
  });

  // O estado exibido deriva da escuta + ativação + conversa.
  const state: WakeWordListenerState =
    !enabled || engine === null
      ? "inativa"
      : conversationStatus === "processing" || conversationStatus === "speaking"
        ? "conversando"
        : activated
          ? "ativada"
          : conversationStatus === "listening"
            ? "conversando"
            : "ouvindo";

  // Liga/desliga a escuta: o motor só carrega os modelos no primeiro
  // `start()`; sem o modelo da palavra, fica indisponível com o motivo
  // explícito e a escuta continua desligada.
  useEffect(() => {
    if (engine === null) {
      return;
    }
    if (!enabled) {
      void engine.stop();
      return;
    }
    let cancelled = false;
    void engine.start().then(() => {
      if (cancelled) {
        return;
      }
      if (!engine.available) {
        setUnavailableReason(engine.unavailableReason);
        setEnabled(false);
        return;
      }
      void syncListening(true).catch(() => {
        if (!cancelled) {
          setUnavailableReason(
            "Não foi possível iniciar a escuta em segundo plano.",
          );
          setEnabled(false);
        }
      });
    });
    return () => {
      cancelled = true;
      void engine.stop();
      void syncListening(false).catch(() =>
        console.warn("[WakeWord] Falha ao encerrar o serviço de escuta."),
      );
    };
  }, [enabled, engine]);

  // Assinatura da detecção: ao ouvir "Lili", marca a ativação e inicia
  // a gravação por voz existente. A assinatura não depende de
  // `engine.available`: os modelos carregam de forma assíncrona no
  // `start()` e o motor só emite detecções quando está escutando.
  useEffect(() => {
    if (engine === null || !enabled) {
      return;
    }
    return engine.onDetection(() => {
      setActivated(true);
      onWakeWordRef.current();
    });
  }, [enabled, engine]);

  // Pausa a detecção enquanto a conversa não está em espera: a voz da
  // assistente (e o próprio pedido) não pode reativar a escuta.
  useEffect(() => {
    if (engine === null || !enabled) {
      return;
    }
    engine.setPaused(conversationStatus !== "idle");
  }, [conversationStatus, enabled, engine]);

  // A ativação termina quando a conversa volta para a espera.
  useEffect(() => {
    if (previousStatusRef.current !== "idle" && conversationStatus === "idle") {
      setActivated(false);
    }
    previousStatusRef.current = conversationStatus;
  }, [conversationStatus]);

  // Só a ativação pela palavra encerra a gravação por silêncio.
  useEffect(() => {
    if (state !== "ativada" || conversationStatus !== "listening") return;
    const start = performance.now();
    let lastVoice = start;
    let consecutive = 0;
    let heardSpeech = false;
    let ended = false;
    let audioTime = start;
    const check = (now: number, level: number) => {
      if (ended) return;
      if (level > VOICE_LEVEL) {
        consecutive++;
        if (consecutive >= 2) heardSpeech = true;
        lastVoice = now;
      } else {
        consecutive = 0;
      }
      const expired = now - start >= MAX_RECORDING_MS;
      if (
        heardSpeech
          ? !expired && now - lastVoice < END_PAUSE_MS
          : now - start < silenceTimeoutMs
      )
        return;
      ended = true;
      setActivated(false);
      if (heardSpeech && speechEndRef.current) speechEndRef.current();
      else onActivationTimeoutRef.current();
    };
    const unsubscribe = engine?.onLevel?.((level) => {
      audioTime += VOICE_CHECK_MS;
      check(audioTime, level);
    });
    const interval = window.setInterval(() => {
      const now = performance.now();
      if (!unsubscribe) check(now, getAudioLevel?.() ?? 0);
      else if (
        now - start >= MAX_RECORDING_MS ||
        (!heardSpeech && now - start >= silenceTimeoutMs)
      )
        check(now, 0);
    }, VOICE_CHECK_MS);
    return () => {
      ended = true;
      unsubscribe?.();
      window.clearInterval(interval);
    };
  }, [state, conversationStatus, getAudioLevel, silenceTimeoutMs, engine]);

  if (engine === null) {
    return null;
  }

  return (
    <div className="flex w-full max-w-2xl flex-wrap items-center justify-between gap-2">
      <p
        role="status"
        aria-label="Estado da escuta"
        className="min-h-11 py-2 text-sm text-cyan-200/80"
      >
        {STATE_LABEL[state]}
      </p>
      <button
        id="lili-listening-toggle"
        type="button"
        onClick={() => {
          setUnavailableReason(null);
          if (enabled) {
            // Desligar encerra também a ativação em andamento.
            if (activated && state === "ativada")
              onActivationTimeoutRef.current();
            setActivated(false);
          }
          setEnabled(!enabled);
        }}
        aria-pressed={enabled}
        aria-label={
          enabled ? "Desligar a escuta por voz" : "Ligar a escuta por voz"
        }
        className="min-h-11 cursor-pointer touch-manipulation rounded-lg border border-cyan-400/30 px-4 py-2 text-sm text-cyan-100 transition-colors hover:bg-cyan-400/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
      >
        {enabled ? "Desligar escuta" : "Ligar escuta"}
      </button>
      {unavailableReason !== null && (
        <p role="alert" className="w-full text-sm text-amber-400">
          Escuta por voz indisponível: {unavailableReason}
        </p>
      )}
    </div>
  );
}
