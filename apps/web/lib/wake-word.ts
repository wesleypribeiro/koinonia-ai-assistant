/**
 * Interface do motor de palavra de ativação (change versoes-fedora-android).
 *
 * Padrão Strategy, como os provedores RVC: o componente de escuta
 * (`WakeWordListener`) consome esta interface e não sabe qual motor
 * está por baixo. Trocar de motor (openWakeWord → Porcupine →
 * Sherpa-ONNX) é trocar a implementação, não a interface nem o fluxo
 * de conversa.
 *
 * Privacidade: a detecção é on-device. O microfone fica aberto durante
 * a escuta, mas o áudio é processado em trechos curtos e descartado em
 * seguida; nenhuma gravação é salva e nada é enviado ao backend antes
 * da ativação. Só o pedido — o áudio depois da palavra — segue o fluxo
 * de conversa existente.
 */

import { OpenWakeWordEngine } from "./openwakeword-engine";

/** Taxa de amostragem que o openWakeWord espera: 16 kHz, mono. */
export const WAKE_WORD_SAMPLE_RATE = 16000;

/** Trecho de áudio que o pipeline consome por vez: 80 ms a 16 kHz. */
export const WAKE_WORD_CHUNK_SAMPLES = 1280;

/** Palavra de ativação aprovada por Wesley (decisão 6 da proposta). */
export const DEFAULT_WAKE_WORD = "Lili";

/** Limiar inicial de detecção (0 a 1); a ajustar no teste com a voz real. */
export const DEFAULT_WAKE_WORD_THRESHOLD = 0.9;

/** Caminho base dos modelos `.onnx`, servidos como arquivos locais. */
export const DEFAULT_WAKE_WORD_MODEL_BASE_URL = "/wake-word";

/**
 * Tempo mínimo entre duas detecções: evita que a mesma fala da palavra
 * dispare a ativação várias vezes seguidas.
 */
export const DEFAULT_WAKE_WORD_DEBOUNCE_MS = 2000;

/** Detecção da palavra, com a pontuação que cruzou o limiar. */
export type WakeWordDetection = {
  /** Pontuação do classificador (0 a 1). */
  score: number;
  /** Limiar configurado no motor. */
  threshold: number;
  /** Instante da detecção (ms desde a origem do tempo da página). */
  detectedAt: number;
};

export type WakeWordEngineOptions = {
  /** Palavra de ativação (padrão: "Lili"). */
  wakeWord?: string;
  /** Limiar de detecção, de 0 a 1 (padrão: 0.9). */
  threshold?: number;
  /**
   * Caminho base dos modelos `.onnx` (padrão: "/wake-word", servido de
   * `apps/web/public/wake-word/`). O modelo da palavra é
   * `<palavra em minúsculas>.onnx` nesse caminho.
   */
  modelBaseUrl?: string;
  /** Tempo mínimo entre detecções, em ms (padrão: 2000). */
  debounceMs?: number;
};

/**
 * Motor de palavra de ativação.
 *
 * Ciclo de vida: `start()` carrega os modelos (na primeira vez) e abre
 * o microfone; `stop()` libera o microfone e para a detecção;
 * `setPaused(true)` pausa só a inferência (o microfone continua aberto,
 * mas o áudio é descartado) enquanto a assistente fala ou já há uma
 * conversa em andamento; `onDetection` registra o ouvinte do evento.
 *
 * Sem o modelo da palavra, `start()` não levanta erro: o motor fica
 * indisponível (`available: false`, com o motivo em
 * `unavailableReason`), a escuta fica desligada e o app funciona como
 * hoje (botão e texto).
 */
export type WakeWordEngine = {
  /** Nome do motor ("openWakeWord", "porcupine", ...). */
  readonly name: string;
  /** Palavra de ativação que este motor detecta. */
  readonly wakeWord: string;
  /** Verdadeiro quando os modelos carregaram e o motor pode escutar. */
  readonly available: boolean;
  /** Motivo da indisponibilidade, ou null quando disponível. */
  readonly unavailableReason: string | null;
  /** Verdadeiro enquanto o microfone está aberto e a escuta ativa. */
  readonly listening: boolean;
  /** Carrega os modelos (se preciso) e abre o microfone. */
  start(): Promise<void>;
  /** Para a detecção e libera o microfone. */
  stop(): Promise<void>;
  cloneStream?(): MediaStream | undefined;
  /** Entrega o RMS a cada 100 ms de áudio, inclusive com a detecção pausada. */
  onLevel?(listener: (level: number) => void): () => void;
  /** Pausa/retoma só a inferência, sem fechar o microfone. */
  setPaused(paused: boolean): void;
  /** Registra um ouvinte de detecção; devolve a função de cancelamento. */
  onDetection(listener: (detection: WakeWordDetection) => void): () => void;
};

/**
 * Cria o motor de wake word configurado (openWakeWord, decisão 1 da
 * proposta). O motor é criado sem tocar o microfone nem a rede: os
 * modelos só são carregados no primeiro `start()`.
 */
export function createWakeWordEngine(
  options: WakeWordEngineOptions = {},
): WakeWordEngine {
  return new OpenWakeWordEngine(options);
}
