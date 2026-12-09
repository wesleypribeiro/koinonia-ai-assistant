/**
 * Nível de áudio em tempo real com a Web Audio API (change jarvis-interface).
 *
 * A esfera do console JARVIS reage ao áudio real: do microfone enquanto
 * grava e do elemento de áudio enquanto reproduz a resposta. A medição
 * usa `AnalyserNode` com dados de domínio de tempo; o nível é o RMS
 * (0 a 1) suavizado por média móvel exponencial, com piso de silêncio
 * para que o ruído de fundo não faça a esfera pulsar no silêncio.
 *
 * A criação é tolerante: se a Web Audio API não existe ou a criação
 * falha, a fonte devolve nível 0 em vez de quebrar a conversa.
 */

export type AudioLevelSource = {
  /** Nível atual de áudio, de 0 (silêncio) a 1 (escala cheia). */
  getLevel(): number;
  /** Libera o contexto de áudio criado pela fonte. */
  close(): void;
};

type AudioContextFactory = () => AudioContext;

const SMOOTHING = 0.3;
const SILENCE_FLOOR = 0.01;
const FFT_SIZE = 2048;

/**
 * RMS dos dados de domínio de tempo (bytes 0–255, 128 = silêncio).
 * Seno em escala cheia ≈ 0,7; silêncio = 0; onda quadrada em escala
 * cheia ≈ 1.
 */
export function computeRmsLevel(bytes: Uint8Array): number {
  if (bytes.length === 0) {
    return 0;
  }
  let sum = 0;
  for (const byte of bytes) {
    const value = (byte - 128) / 128;
    sum += value * value;
  }
  return Math.sqrt(sum / bytes.length);
}

/**
 * Média móvel exponencial do nível, com piso de silêncio: valores
 * abaixo do piso são tratados como silêncio.
 */
export function smoothLevel(previous: number, current: number): number {
  const value = current < SILENCE_FLOOR ? 0 : current;
  return previous + SMOOTHING * (value - previous);
}

function silentSource(): AudioLevelSource {
  return {
    getLevel: () => 0,
    close: () => undefined,
  };
}

function createSource(
  createAnalyser: (context: AudioContext) => AnalyserNode,
  createContext: AudioContextFactory,
): AudioLevelSource {
  try {
    const context = createContext();
    if (typeof context.resume === "function") {
      // O contexto pode nascer suspenso (política de autoplay); se
      // continuar suspenso, o nível fica 0 e a esfera fica estática.
      void context.resume().catch(() => undefined);
    }
    const analyser = createAnalyser(context);
    analyser.fftSize = FFT_SIZE;
    const data = new Uint8Array(analyser.fftSize);
    let smoothed = 0;
    return {
      getLevel() {
        analyser.getByteTimeDomainData(data);
        smoothed = smoothLevel(smoothed, computeRmsLevel(data));
        return smoothed;
      },
      close() {
        void context.close().catch(() => undefined);
      },
    };
  } catch {
    return silentSource();
  }
}

function defaultAudioContext(): AudioContext {
  return new AudioContext();
}

/** Mede o nível do microfone a partir do `MediaStream` da gravação. */
export function createMicrophoneLevelSource(
  stream: MediaStream,
  createContext: AudioContextFactory = defaultAudioContext,
): AudioLevelSource {
  return createSource((context) => {
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    source.connect(analyser);
    // Sem ligação à saída: o microfone não deve realimentar o alto-falante.
    return analyser;
  }, createContext);
}

/**
 * Mede o nível do áudio reproduzido por um elemento `<audio>`.
 * O analisador é ligado à saída, para o áudio continuar audível.
 * Cada elemento aceita um só `MediaElementAudioSourceNode`; cada
 * trecho de reprodução cria um elemento novo, então cada fonte é
 * criada uma vez por elemento e fechada no fim da reprodução.
 */
export function createElementLevelSource(
  element: HTMLAudioElement,
  createContext: AudioContextFactory = defaultAudioContext,
): AudioLevelSource {
  return createSource((context) => {
    const source = context.createMediaElementSource(element);
    const analyser = context.createAnalyser();
    source.connect(analyser);
    analyser.connect(context.destination);
    return analyser;
  }, createContext);
}
