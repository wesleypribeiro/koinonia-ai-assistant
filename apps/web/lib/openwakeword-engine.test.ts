import { describe, expect, it, vi } from "vitest";
import {
  OpenWakeWordEngine,
  OpenWakeWordPipeline,
  type OnnxRuntimeLike,
  type OnnxSessionLike,
  type OnnxTensorLike,
} from "./openwakeword-engine";
import type { MicrophoneCapture } from "./wake-word-capture";

/**
 * Motor falso do openWakeWord: sessões e microfone falsos, amostras de
 * áudio como dados. Nenhum teste aqui exige microfone, alto-falante ou
 * modelo real.
 *
 * O extrator de mel falso devolve 5 quadros por trecho de 80 ms, como
 * o modelo real validado nesta VM; o embedding falso devolve 96
 * valores; o classificador falso devolve a pontuação configurada.
 */

class FakeTensor implements OnnxTensorLike {
  constructor(
    public readonly type: "float32",
    public readonly data: Float32Array,
    public readonly dims: readonly number[],
  ) {}
}

function createFakeSession(
  inputName: string,
  outputName: string,
  outputDims: readonly number[],
  outputData: Float32Array,
  onRun?: (feeds: Record<string, OnnxTensorLike>) => void,
): OnnxSessionLike & { runSpy: ReturnType<typeof vi.fn> } {
  const runSpy = vi.fn(async (feeds: Record<string, OnnxTensorLike>) => {
    onRun?.(feeds);
    return {
      [outputName]: new FakeTensor("float32", outputData, outputDims),
    };
  });
  return {
    inputNames: [inputName],
    outputNames: [outputName],
    run: runSpy,
    runSpy,
  };
}

function createFakeRuntime(
  classifierScore = 0.9,
  failFiles: string[] = [],
): {
  runtime: OnnxRuntimeLike;
  sessions: Record<string, ReturnType<typeof createFakeSession>>;
  createdUrls: string[];
} {
  const createdUrls: string[] = [];
  const sessions = {
    mel: createFakeSession(
      "input",
      "output",
      [1, 1, 5, 32],
      new Float32Array(5 * 32).fill(10),
    ),
    embedding: createFakeSession(
      "input_1",
      "conv2d_19",
      [1, 1, 1, 96],
      new Float32Array(96).fill(0.5),
    ),
    classifier: createFakeSession(
      "input",
      "output",
      [1, 1],
      new Float32Array([classifierScore]),
    ),
  };
  const runtime: OnnxRuntimeLike = {
    InferenceSession: {
      create: vi.fn(async (url: string) => {
        createdUrls.push(url);
        const file = url.split("/").pop() ?? url;
        if (failFiles.includes(file)) {
          throw new Error(`não encontrado: ${url}`);
        }
        if (file === "melspectrogram.onnx") return sessions.mel;
        if (file === "embedding_model.onnx") return sessions.embedding;
        return sessions.classifier;
      }),
    },
    Tensor: FakeTensor,
    env: { wasm: {} },
  };
  return { runtime, sessions, createdUrls };
}

function createFakeCapture(): {
  capture: MicrophoneCapture;
  emit: (samples: Float32Array, sampleRate?: number) => void;
  startSpy: ReturnType<typeof vi.fn>;
  stopSpy: ReturnType<typeof vi.fn>;
} {
  let onAudio: ((samples: Float32Array, rate: number) => void) | null = null;
  const startSpy = vi.fn(async (cb) => {
    onAudio = cb;
  });
  const stopSpy = vi.fn();
  return {
    capture: { start: startSpy, stop: stopSpy },
    emit: (samples, sampleRate = 16000) => {
      onAudio?.(samples, sampleRate);
    },
    startSpy,
    stopSpy,
  };
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 10));
}

describe("OpenWakeWordPipeline", () => {
  function buildPipeline(classifierScore = 0.9, threshold = 0.5) {
    const { sessions } = createFakeRuntime(classifierScore);
    const pipeline = new OpenWakeWordPipeline(
      sessions.mel,
      sessions.embedding,
      sessions.classifier,
      FakeTensor,
      threshold,
    );
    return { pipeline, sessions };
  }

  async function feedChunks(
    pipeline: OpenWakeWordPipeline,
    count: number,
  ): Promise<number[]> {
    const scores: number[] = [];
    for (let i = 0; i < count; i += 1) {
      scores.push(await pipeline.processChunk(new Int16Array(1280).fill(100)));
    }
    return scores;
  }

  it("roda o mel com [1, 1280] e o embedding com [1, 76, 32, 1]", async () => {
    const { pipeline, sessions } = buildPipeline();
    await feedChunks(pipeline, 16);
    const melFeed = sessions.mel.runSpy.mock.calls[0][0] as Record<
      string,
      OnnxTensorLike
    >;
    expect(Object.keys(melFeed)).toEqual(["input"]);
    expect(melFeed.input.dims).toEqual([1, 1280]);
    const embFeed = sessions.embedding.runSpy.mock.calls[0][0] as Record<
      string,
      OnnxTensorLike
    >;
    expect(Object.keys(embFeed)).toEqual(["input_1"]);
    expect(embFeed.input_1.dims).toEqual([1, 76, 32, 1]);
  });

  it("roda o classificador com os últimos 16 embeddings [1, 16, 96]", async () => {
    const { pipeline, sessions } = buildPipeline();
    // 16 trechos para o primeiro embedding + 15 para completar os 16
    // embeddings do contexto do classificador.
    await feedChunks(pipeline, 31);
    expect(sessions.classifier.runSpy).toHaveBeenCalledTimes(1);
    const feed = sessions.classifier.runSpy.mock.calls[0][0] as Record<
      string,
      OnnxTensorLike
    >;
    expect(Object.keys(feed)).toEqual(["input"]);
    expect(feed.input.dims).toEqual([1, 16, 96]);
  });

  it("zera as 5 primeiras pontuações e devolve a pontuação depois", async () => {
    const { pipeline } = buildPipeline(0.9);
    const scores = await feedChunks(pipeline, 37);
    // O classificador roda a partir do trecho 31; os trechos 31–35 são
    // o aquecimento zerado e o trecho 36 devolve a pontuação real.
    expect(scores.slice(0, 35)).toEqual(new Array(35).fill(0));
    expect(scores[35]).toBeCloseTo(0.9);
  });

  it("não pontua antes de acumular 76 quadros mel", async () => {
    const { pipeline, sessions } = buildPipeline();
    await feedChunks(pipeline, 15);
    expect(sessions.embedding.runSpy).not.toHaveBeenCalled();
    expect(sessions.classifier.runSpy).not.toHaveBeenCalled();
  });
});

it("exige quatro pontuações seguidas e descarta sequências interrompidas", () => {
  const { sessions } = createFakeRuntime();
  const pipeline = new OpenWakeWordPipeline(
    sessions.mel,
    sessions.embedding,
    sessions.classifier,
    FakeTensor,
    0.9,
  );
  expect(
    [0.71, 0.97, 0.97, 0.97, 0.89, 0.94, 0.96, 0.95, 0.9].map((score) =>
      pipeline.isDetection(score),
    ),
  ).toEqual([false, false, false, false, false, false, false, false, true]);
  expect(pipeline.freshWindow().isDetection(0.99)).toBe(false);
});

describe("OpenWakeWordEngine", () => {
  it("carrega os três modelos como arquivos locais e abre o microfone", async () => {
    const { runtime, createdUrls } = createFakeRuntime();
    const fake = createFakeCapture();
    const engine = new OpenWakeWordEngine(
      {},
      { loadRuntime: async () => runtime, createCapture: () => fake.capture },
    );
    await engine.start();
    expect(engine.available).toBe(true);
    expect(engine.listening).toBe(true);
    expect(createdUrls).toEqual([
      "/wake-word/melspectrogram.onnx",
      "/wake-word/embedding_model.onnx",
      "/wake-word/lili.onnx",
    ]);
    expect(fake.startSpy).toHaveBeenCalledTimes(1);
  });

  it("emite o evento de detecção após confirmar a sequência no limiar padrão", async () => {
    const { runtime } = createFakeRuntime(0.97);
    const fake = createFakeCapture();
    const engine = new OpenWakeWordEngine(
      { debounceMs: 60000 },
      { loadRuntime: async () => runtime, createCapture: () => fake.capture },
    );
    const detections: { score: number; threshold: number }[] = [];
    engine.onDetection((detection) => detections.push(detection));
    await engine.start();
    // 39 trechos de 80 ms: 16 para o primeiro embedding, mais 15 para completar
    // o contexto, 5 de aquecimento e 4 para confirmar a palavra.
    fake.emit(new Float32Array(1280 * 39).fill(0.1));
    await flush();
    await flush();
    expect(detections).toHaveLength(1);
    expect(detections[0].score).toBeCloseTo(0.97);
    expect(detections[0].threshold).toBe(0.9);
  });

  it("não emite detecção quando a pontuação fica abaixo do limiar", async () => {
    const { runtime } = createFakeRuntime(0.2);
    const fake = createFakeCapture();
    const engine = new OpenWakeWordEngine(
      {},
      { loadRuntime: async () => runtime, createCapture: () => fake.capture },
    );
    const detections: unknown[] = [];
    engine.onDetection((detection) => detections.push(detection));
    await engine.start();
    fake.emit(new Float32Array(1280 * 40).fill(0.1));
    await flush();
    await flush();
    expect(detections).toHaveLength(0);
  });

  it("respeita o debounce entre detecções", async () => {
    const { runtime } = createFakeRuntime(0.97);
    const fake = createFakeCapture();
    const engine = new OpenWakeWordEngine(
      { debounceMs: 60000 },
      { loadRuntime: async () => runtime, createCapture: () => fake.capture },
    );
    const detections: unknown[] = [];
    engine.onDetection((detection) => detections.push(detection));
    await engine.start();
    fake.emit(new Float32Array(1280 * 50).fill(0.1));
    await flush();
    await flush();
    expect(detections).toHaveLength(1);
  });

  it("não processa áudio enquanto pausado e retoma depois", async () => {
    const { runtime, sessions } = createFakeRuntime(0.97);
    const fake = createFakeCapture();
    const engine = new OpenWakeWordEngine(
      { debounceMs: 60000 },
      { loadRuntime: async () => runtime, createCapture: () => fake.capture },
    );
    const detections: unknown[] = [];
    engine.onDetection((detection) => detections.push(detection));
    await engine.start();
    engine.setPaused(true);
    fake.emit(new Float32Array(1280 * 40).fill(0.1));
    await flush();
    expect(sessions.classifier.runSpy).not.toHaveBeenCalled();
    expect(detections).toHaveLength(0);
    engine.setPaused(false);
    fake.emit(new Float32Array(1280 * 40).fill(0.1));
    await flush();
    await flush();
    expect(detections).toHaveLength(1);
  });

  it("libera o microfone ao parar", async () => {
    const { runtime } = createFakeRuntime();
    const fake = createFakeCapture();
    const engine = new OpenWakeWordEngine(
      {},
      { loadRuntime: async () => runtime, createCapture: () => fake.capture },
    );
    await engine.start();
    expect(engine.listening).toBe(true);
    await engine.stop();
    expect(engine.listening).toBe(false);
    expect(fake.stopSpy).toHaveBeenCalledTimes(1);
  });

  it("fica indisponível sem o modelo da palavra, sem levantar erro", async () => {
    const { runtime, createdUrls } = createFakeRuntime(0.97, ["lili.onnx"]);
    const fake = createFakeCapture();
    const engine = new OpenWakeWordEngine(
      {},
      { loadRuntime: async () => runtime, createCapture: () => fake.capture },
    );
    await engine.start();
    expect(engine.available).toBe(false);
    expect(engine.listening).toBe(false);
    expect(engine.unavailableReason).toContain("lili.onnx");
    expect(createdUrls).toContain("/wake-word/lili.onnx");
    expect(fake.startSpy).not.toHaveBeenCalled();
  });

  it("fica indisponível sem o extrator de mel, sem levantar erro", async () => {
    const { runtime } = createFakeRuntime(0.97, ["melspectrogram.onnx"]);
    const fake = createFakeCapture();
    const engine = new OpenWakeWordEngine(
      {},
      { loadRuntime: async () => runtime, createCapture: () => fake.capture },
    );
    await engine.start();
    expect(engine.available).toBe(false);
    expect(engine.unavailableReason).toContain("melspectrogram.onnx");
    expect(fake.startSpy).not.toHaveBeenCalled();
  });

  it("usa o caminho de modelos e o limiar configurados", async () => {
    const { runtime, createdUrls } = createFakeRuntime();
    const fake = createFakeCapture();
    const engine = new OpenWakeWordEngine(
      { modelBaseUrl: "/modelos/lili", threshold: 0.7 },
      { loadRuntime: async () => runtime, createCapture: () => fake.capture },
    );
    await engine.start();
    expect(createdUrls[0]).toBe("/modelos/lili/melspectrogram.onnx");
    expect(engine.threshold).toBe(0.7);
  });

  it("reamostra o áudio quando o contexto não roda a 16 kHz", async () => {
    const { runtime, sessions } = createFakeRuntime(0.97);
    const fake = createFakeCapture();
    const engine = new OpenWakeWordEngine(
      { debounceMs: 60000 },
      { loadRuntime: async () => runtime, createCapture: () => fake.capture },
    );
    const detections: unknown[] = [];
    engine.onDetection((detection) => detections.push(detection));
    await engine.start();
    // 48 kHz: 3x mais amostras para os mesmos 39 trechos de 80 ms.
    fake.emit(new Float32Array(1280 * 39 * 3).fill(0.1), 48000);
    await flush();
    await flush();
    expect(sessions.classifier.runSpy).toHaveBeenCalled();
    expect(detections).toHaveLength(1);
  });
});

it("permite ligar novamente após recusar o microfone", async () => {
  const { runtime } = createFakeRuntime();
  const fake = createFakeCapture();
  fake.startSpy.mockRejectedValueOnce(
    new DOMException("Denied", "NotAllowedError"),
  );
  const engine = new OpenWakeWordEngine(
    {},
    { loadRuntime: async () => runtime, createCapture: () => fake.capture },
  );
  await engine.start();
  expect(engine.unavailableReason).toMatch(/permissão/i);
  expect(engine.listening).toBe(false);
  await engine.start();
  expect(engine.available).toBe(true);
  expect(engine.unavailableReason).toBeNull();
  expect(engine.listening).toBe(true);
  await engine.stop();
});
it("não pede microfone se desligado durante o carregamento", async () => {
  const { runtime } = createFakeRuntime();
  const fake = createFakeCapture();
  const engine = new OpenWakeWordEngine(
    {},
    { loadRuntime: async () => runtime, createCapture: () => fake.capture },
  );
  const pending = engine.start();
  await engine.stop();
  await pending;
  expect(fake.startSpy).not.toHaveBeenCalled();
  expect(engine.listening).toBe(false);
});

it("mede 100 ms de áudio por vez durante a pausa da inferência", async () => {
  const { runtime } = createFakeRuntime();
  const fake = createFakeCapture();
  const engine = new OpenWakeWordEngine(
    {},
    { loadRuntime: async () => runtime, createCapture: () => fake.capture },
  );
  await engine.start();
  engine.setPaused(true);
  const level = vi.fn();
  const off = engine.onLevel(level);
  fake.emit(new Float32Array(1599).fill(0.25));
  expect(level).not.toHaveBeenCalled();
  fake.emit(new Float32Array([0.25]));
  expect(level).toHaveBeenCalledWith(0.25);
  off();
  fake.emit(new Float32Array(1600));
  expect(level).toHaveBeenCalledTimes(1);
  await engine.stop();
});

it("exige novo contexto após a pausa mesmo com uma inferência pendente", async () => {
  const { runtime, sessions } = createFakeRuntime(0.97);
  const fake = createFakeCapture();
  const engine = new OpenWakeWordEngine(
    { debounceMs: 0 },
    { loadRuntime: async () => runtime, createCapture: () => fake.capture },
  );
  await engine.start();
  fake.emit(new Float32Array(1280 * 40).fill(0.1));
  await flush();
  expect(sessions.classifier.runSpy).toHaveBeenCalled();
  const notify = vi.fn();
  engine.onDetection(notify);
  fake.emit(new Float32Array(1280));
  engine.setPaused(true);
  fake.emit(new Float32Array(1280 * 40));
  engine.setPaused(false);
  fake.emit(new Float32Array(1280 * 2));
  await flush();
  expect(notify).not.toHaveBeenCalled();
  fake.emit(new Float32Array(1280 * 40).fill(0.1));
  await flush();
  expect(notify).toHaveBeenCalled();
  await engine.stop();
});
