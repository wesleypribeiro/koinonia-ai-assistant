/**
 * Motor openWakeWord via ONNX Runtime Web (change versoes-fedora-android).
 *
 * Pipeline de 3 estágios, igual ao `openWakeWord` em Python
 * (`dscripka/openWakeWord`, Apache-2.0 — ver `model.py` e `utils.py`):
 *
 * 1. `melspectrogram.onnx`: trecho de 1280 amostras int16 (80 ms) →
 *    quadros mel (32 bandas), com a transformação `x/10 + 2`;
 * 2. `embedding_model.onnx`: janela de 76 quadros mel → embedding de
 *    96 dimensões (reimplementação do `speech_embedding` do Google);
 * 3. `<palavra>.onnx` (aqui, `lili.onnx`): últimos 16 embeddings →
 *    pontuação de 0 a 1, confirmada após quatro resultados consecutivos.
 *
 * As formas foram validadas nesta VM com os extratores reais
 * (v0.5.1): 1280 amostras → 5 quadros mel; o embedding devolve 96
 * valores. O primeiro embedding só existe com 76 quadros mel
 * acumulados (~1,3 s de áudio) e a primeira pontuação, com 16
 * embeddings (~1,3 s depois); as 5 primeiras pontuações são zeradas,
 * como no Python. A detecção só começa, portanto, ~3,1 s depois de
 * ligar a escuta — comportamento do modelo, não defeito.
 *
 * Sem o `lili.onnx` (o treino é pré-requisito do Wesley, tarefa 0.2
 * da change), `start()` marca o motor como indisponível com o motivo
 * explícito e não levanta erro: a escuta fica desligada e o app
 * funciona como hoje.
 */

import type {
  WakeWordDetection,
  WakeWordEngine,
  WakeWordEngineOptions,
} from "./wake-word";
import {
  DEFAULT_WAKE_WORD,
  DEFAULT_WAKE_WORD_DEBOUNCE_MS,
  DEFAULT_WAKE_WORD_MODEL_BASE_URL,
  DEFAULT_WAKE_WORD_THRESHOLD,
  WAKE_WORD_CHUNK_SAMPLES,
  WAKE_WORD_SAMPLE_RATE,
} from "./wake-word";
import {
  floatToInt16,
  resampleToSampleRate,
  SampleAccumulator,
} from "./wake-word-audio";
import {
  createMicrophoneCapture,
  type MicrophoneCapture,
  type AudioCaptureCallback,
} from "./wake-word-capture";

/** Tensor mínimo que o pipeline precisa: forma e dados float32. */
export type OnnxTensorLike = {
  readonly dims: readonly number[];
  readonly data: Float32Array;
};

/** Sessão ONNX mínima: nomes de entrada/saída e inferência. */
export type OnnxSessionLike = {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  run(
    feeds: Record<string, OnnxTensorLike>,
  ): Promise<Record<string, OnnxTensorLike>>;
};

/** Runtime ONNX mínimo que o motor precisa (o `onnxruntime-web` real o satisfaz). */
export type OnnxRuntimeLike = {
  InferenceSession: {
    create(
      source: string,
      options?: { executionProviders?: string[] },
    ): Promise<OnnxSessionLike>;
  };
  Tensor: new (
    type: "float32",
    data: Float32Array,
    dims: readonly number[],
  ) => OnnxTensorLike;
  env: { wasm: { wasmPaths?: string; numThreads?: number } };
};

export type OpenWakeWordEngineDeps = {
  /** Carrega o ONNX Runtime Web (padrão: import dinâmico de `onnxruntime-web`). */
  loadRuntime?: () => Promise<OnnxRuntimeLike>;
  /** Cria a captura de microfone (padrão: Web Audio + AudioWorklet). */
  createCapture?: () => MicrophoneCapture;
};

const MEL_WINDOW_FRAMES = 76;
const MEL_BUFFER_MAX_FRAMES = 970;
const EMBEDDING_DIM = 96;
const CLASSIFIER_FRAMES = 16;
const FEATURE_BUFFER_MAX_LEN = 120;
const WARMUP_FRAMES = 5;
const CONFIRMATION_FRAMES = 4;

/**
 * Pipeline de 3 estágios sobre amostras int16. Não conhece microfone
 * nem DOM: recebe trechos de 1280 amostras e devolve a pontuação do
 * classificador (0 quando ainda não há contexto suficiente).
 */
export class OpenWakeWordPipeline {
  private readonly melBuffer: Float32Array[] = [];
  private readonly featureBuffer: Float32Array[] = [];
  private scoredFrames = 0;
  private consecutiveHits = 0;

  constructor(
    private readonly melSession: OnnxSessionLike,
    private readonly embeddingSession: OnnxSessionLike,
    private readonly classifierSession: OnnxSessionLike,
    private readonly tensorFactory: OnnxRuntimeLike["Tensor"],
    private readonly threshold: number,
  ) {}

  /** Compartilha os modelos, mas não o histórico nem a inferência em curso. */
  freshWindow(): OpenWakeWordPipeline {
    return new OpenWakeWordPipeline(
      this.melSession,
      this.embeddingSession,
      this.classifierSession,
      this.tensorFactory,
      this.threshold,
    );
  }

  /** Processa um trecho de 80 ms e devolve a pontuação (0 a 1). */
  async processChunk(samples: Int16Array): Promise<number> {
    const mel = await this.runMelspec(samples);
    for (let frame = 0; frame < mel.length / 32; frame += 1) {
      this.melBuffer.push(mel.slice(frame * 32, (frame + 1) * 32));
    }
    if (this.melBuffer.length > MEL_BUFFER_MAX_FRAMES) {
      this.melBuffer.splice(0, this.melBuffer.length - MEL_BUFFER_MAX_FRAMES);
    }
    if (this.melBuffer.length < MEL_WINDOW_FRAMES) {
      return 0;
    }
    const embedding = await this.runEmbedding(
      this.melBuffer.slice(-MEL_WINDOW_FRAMES),
    );
    this.featureBuffer.push(embedding);
    if (this.featureBuffer.length > FEATURE_BUFFER_MAX_LEN) {
      this.featureBuffer.splice(
        0,
        this.featureBuffer.length - FEATURE_BUFFER_MAX_LEN,
      );
    }
    if (this.featureBuffer.length < CLASSIFIER_FRAMES) {
      return 0;
    }
    const score = await this.runClassifier(
      this.featureBuffer.slice(-CLASSIFIER_FRAMES),
    );
    this.scoredFrames += 1;
    // Como no Python: as 5 primeiras pontuações são zeradas, para o
    // modelo aquecer sem disparar falsos positivos no início.
    if (this.scoredFrames <= WARMUP_FRAMES) {
      return 0;
    }
    return score;
  }

  /** Cada janela nova começa sem confirmação. Picos isolados não ativam. */
  isDetection(score: number): boolean {
    this.consecutiveHits =
      score >= this.threshold ? this.consecutiveHits + 1 : 0;
    return this.consecutiveHits === CONFIRMATION_FRAMES;
  }

  private async runMelspec(samples: Int16Array): Promise<Float32Array> {
    const input = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i += 1) {
      input[i] = samples[i];
    }
    const output = await this.melSession.run({
      [this.melSession.inputNames[0]]: new this.tensorFactory(
        "float32",
        input,
        [1, samples.length],
      ),
    });
    const tensor = output[this.melSession.outputNames[0]];
    const frames = tensor.dims[tensor.dims.length - 2];
    const bins = tensor.dims[tensor.dims.length - 1];
    const mel = new Float32Array(frames * bins);
    for (let i = 0; i < mel.length; i += 1) {
      // Transformação do openWakeWord para aproximar o mel nativo do
      // TensorFlow (`utils.py`, `_get_melspectrogram`).
      mel[i] = tensor.data[i] / 10 + 2;
    }
    return mel;
  }

  private async runEmbedding(window: Float32Array[]): Promise<Float32Array> {
    const input = new Float32Array(MEL_WINDOW_FRAMES * 32);
    window.forEach((frame, index) => {
      input.set(frame, index * 32);
    });
    const output = await this.embeddingSession.run({
      [this.embeddingSession.inputNames[0]]: new this.tensorFactory(
        "float32",
        input,
        [1, MEL_WINDOW_FRAMES, 32, 1],
      ),
    });
    const tensor = output[this.embeddingSession.outputNames[0]];
    return tensor.data.slice(0, EMBEDDING_DIM);
  }

  private async runClassifier(frames: Float32Array[]): Promise<number> {
    const input = new Float32Array(CLASSIFIER_FRAMES * EMBEDDING_DIM);
    frames.forEach((embedding, index) => {
      input.set(embedding, index * EMBEDDING_DIM);
    });
    const output = await this.classifierSession.run({
      [this.classifierSession.inputNames[0]]: new this.tensorFactory(
        "float32",
        input,
        [1, CLASSIFIER_FRAMES, EMBEDDING_DIM],
      ),
    });
    const tensor = output[this.classifierSession.outputNames[0]];
    return tensor.data[0] ?? 0;
  }
}

async function defaultLoadRuntime(): Promise<OnnxRuntimeLike> {
  const ort = (await import("onnxruntime-web")) as unknown as OnnxRuntimeLike;
  // Os arquivos `.wasm` do runtime são copiados para `public/ort/` na
  // instalação (`scripts/copy-ort-wasm.mjs`, via `postinstall`).
  ort.env.wasm.wasmPaths = "/ort/";
  // Um thread basta para os modelos pequenos do wake word e evita
  // exigir isolamento cross-origin (SharedArrayBuffer) na página.
  ort.env.wasm.numThreads = 1;
  return ort;
}

function log(message: string): void {
  // Logs de escuta no console do navegador, para depuração da ativação.
  console.info(`[WakeWord] ${message}`);
}

export class OpenWakeWordEngine implements WakeWordEngine {
  readonly name = "openWakeWord";
  readonly wakeWord: string;
  readonly threshold: number;
  readonly modelBaseUrl: string;
  readonly debounceMs: number;
  available = false;
  unavailableReason: string | null = null;
  listening = false;

  private readonly deps: Required<OpenWakeWordEngineDeps>;
  private pipeline: OpenWakeWordPipeline | null = null;
  private generation = 0;
  private capture: MicrophoneCapture | null = null;
  private accumulator = new SampleAccumulator();
  private processing: Promise<void> = Promise.resolve();
  private paused = false;
  // -Infinity: a primeira detecção nunca é suprimida pelo debounce
  // (performance.now() é pequeno no início da página).
  private lastDetectionAt = Number.NEGATIVE_INFINITY;
  private readonly listeners = new Set<
    (detection: WakeWordDetection) => void
  >();

  constructor(
    options: WakeWordEngineOptions = {},
    deps: OpenWakeWordEngineDeps = {},
  ) {
    this.wakeWord = options.wakeWord ?? DEFAULT_WAKE_WORD;
    this.threshold = options.threshold ?? DEFAULT_WAKE_WORD_THRESHOLD;
    this.modelBaseUrl =
      options.modelBaseUrl ?? DEFAULT_WAKE_WORD_MODEL_BASE_URL;
    this.debounceMs = options.debounceMs ?? DEFAULT_WAKE_WORD_DEBOUNCE_MS;
    this.deps = {
      loadRuntime: deps.loadRuntime ?? defaultLoadRuntime,
      createCapture: deps.createCapture ?? createMicrophoneCapture,
    };
  }

  async start(): Promise<void> {
    if (this.listening) {
      return;
    }
    const generation = ++this.generation;
    if (this.pipeline === null) {
      const loaded = await this.loadModels();
      if (!loaded) {
        // Sem modelo da palavra (ou sem extrator): motor indisponível,
        // escuta desligada, sem erro na tela.
        log(`motor indisponível: ${this.unavailableReason}`);
        return;
      }
    }
    if (generation !== this.generation) return;
    this.capture = this.deps.createCapture();
    try {
      await this.capture.start((samples, sampleRate) => {
        if (generation !== this.generation) return;
        this.measure?.(samples, sampleRate);
        this.onAudio(samples, sampleRate);
      });
    } catch (err) {
      if (generation !== this.generation) return;
      this.capture?.stop();
      this.capture = null;
      this.available = false;
      this.unavailableReason =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Verifique a permissão do microfone nas configurações do app e tente ligar a escuta novamente."
          : err instanceof DOMException && err.name === "AbortError"
            ? "Não foi possível iniciar o processador de áudio. Tente ligar a escuta novamente."
            : "Não foi possível iniciar a captura do microfone.";
      log(`motor indisponível: ${this.unavailableReason}`);
      return;
    }
    if (generation !== this.generation) return;
    this.available = true;
    this.unavailableReason = null;
    this.listening = true;
    log(`escuta ligada (palavra "${this.wakeWord}", limiar ${this.threshold})`);
  }

  async stop(): Promise<void> {
    this.generation += 1;
    if (!this.listening && this.capture === null) {
      return;
    }
    this.measure = undefined;
    this.capture?.stop();
    this.capture = null;
    this.clearDetectionWindow();
    this.listening = false;
    this.paused = false;
    log("escuta desligada");
  }

  cloneStream() {
    return this.capture?.cloneStream?.();
  }

  private measure?: AudioCaptureCallback;

  onLevel(listener: (level: number) => void) {
    let energy = 0,
      count = 0;
    const measure: AudioCaptureCallback = (samples, rate) => {
      for (const sample of samples) {
        energy += sample * sample;
        if (++count >= rate / 10) {
          listener(Math.sqrt(energy / count));
          energy = count = 0;
        }
      }
    };
    this.measure = measure;
    return () => {
      if (this.measure === measure) this.measure = undefined;
    };
  }

  private clearDetectionWindow() {
    this.accumulator.clear();
    this.pipeline = this.pipeline?.freshWindow() ?? null;
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) {
      return;
    }
    this.paused = paused;
    if (paused) this.clearDetectionWindow();
    log(paused ? "detecção pausada" : "detecção retomada");
  }

  onDetection(listener: (detection: WakeWordDetection) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async loadModels(): Promise<boolean> {
    let runtime: OnnxRuntimeLike;
    try {
      runtime = await this.deps.loadRuntime();
    } catch {
      this.unavailableReason = "ONNX Runtime Web não carregou neste navegador.";
      return false;
    }
    const base = this.modelBaseUrl.replace(/\/+$/, "");
    const files = [
      { label: "extrator de mel", file: "melspectrogram.onnx" },
      { label: "extrator de embedding", file: "embedding_model.onnx" },
      {
        label: `modelo da palavra "${this.wakeWord}"`,
        file: `${this.wakeWord.toLowerCase()}.onnx`,
      },
    ] as const;
    const sessions: OnnxSessionLike[] = [];
    for (const { label, file } of files) {
      try {
        sessions.push(
          await runtime.InferenceSession.create(`${base}/${file}`, {
            executionProviders: ["wasm"],
          }),
        );
      } catch {
        this.unavailableReason =
          file === `${this.wakeWord.toLowerCase()}.onnx`
            ? `Modelo da palavra "${this.wakeWord}" não encontrado em ${base}/${file} — treine o modelo (tarefa 0.2) e salve o arquivo nesse caminho.`
            : `Não foi possível carregar o ${label} (${base}/${file}).`;
        return false;
      }
    }
    const [melSession, embeddingSession, classifierSession] = sessions as [
      OnnxSessionLike,
      OnnxSessionLike,
      OnnxSessionLike,
    ];
    this.pipeline = new OpenWakeWordPipeline(
      melSession,
      embeddingSession,
      classifierSession,
      runtime.Tensor,
      this.threshold,
    );
    this.available = true;
    this.unavailableReason = null;
    return true;
  }

  private onAudio(samples: Float32Array, sampleRate: number): void {
    const generation = this.generation;
    const pipeline = this.pipeline;
    if (this.paused || !pipeline) return;
    const at16k =
      sampleRate === WAKE_WORD_SAMPLE_RATE
        ? samples
        : resampleToSampleRate(samples, sampleRate, WAKE_WORD_SAMPLE_RATE);
    // O acumulador junta os quadros curtos do microfone em trechos de
    // 80 ms; a conversão para int16 acontece por trecho completo.
    const chunks = this.accumulator.push(at16k, WAKE_WORD_CHUNK_SAMPLES);
    for (const chunk of chunks) {
      const chunkInt16 = floatToInt16(chunk);
      // Encadeia o processamento para nunca rodar dois trechos em
      // paralelo nem reordenar as pontuações.
      this.processing = this.processing.then(async () => {
        if (
          generation !== this.generation ||
          this.paused ||
          pipeline !== this.pipeline
        ) {
          return;
        }
        const score = await pipeline.processChunk(chunkInt16);
        if (
          generation !== this.generation ||
          this.paused ||
          pipeline !== this.pipeline ||
          !pipeline.isDetection(score)
        ) {
          return;
        }
        const now = performance.now();
        if (now - this.lastDetectionAt < this.debounceMs) {
          return;
        }
        this.lastDetectionAt = now;
        const detection: WakeWordDetection = {
          score,
          threshold: this.threshold,
          detectedAt: now,
        };
        log(
          `"${this.wakeWord}" detectada (pontuação ${score.toFixed(2)}, limiar ${this.threshold})`,
        );
        for (const listener of this.listeners) {
          listener(detection);
        }
      });
    }
  }
}
