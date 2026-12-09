import { describe, expect, it, vi } from "vitest";
import {
  computeRmsLevel,
  createElementLevelSource,
  createMicrophoneLevelSource,
  smoothLevel,
} from "./audio-level";

function sineBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  for (let index = 0; index < length; index += 1) {
    bytes[index] = Math.round(
      128 + 127 * Math.sin((2 * Math.PI * index) / length),
    );
  }
  return bytes;
}

describe("computeRmsLevel", () => {
  it("silêncio é 0", () => {
    expect(computeRmsLevel(new Uint8Array(2048).fill(128))).toBe(0);
  });

  it("array vazio é 0", () => {
    expect(computeRmsLevel(new Uint8Array(0))).toBe(0);
  });

  it("seno em escala cheia é ~0,7", () => {
    const level = computeRmsLevel(sineBytes(2048));
    expect(level).toBeGreaterThan(0.65);
    expect(level).toBeLessThan(0.75);
  });

  it("sinal em escala cheia não passa de 1", () => {
    expect(computeRmsLevel(new Uint8Array(2048).fill(255))).toBeLessThanOrEqual(
      1,
    );
    expect(computeRmsLevel(new Uint8Array(2048).fill(0))).toBeLessThanOrEqual(
      1,
    );
  });
});

describe("smoothLevel", () => {
  it("aproxima o nível atual com o fator de suavização", () => {
    expect(smoothLevel(0, 1)).toBeCloseTo(0.3, 5);
    expect(smoothLevel(0.5, 1)).toBeCloseTo(0.65, 5);
  });

  it("trata valores abaixo do piso de silêncio como silêncio", () => {
    expect(smoothLevel(0.5, 0.005)).toBeCloseTo(0.35, 5);
  });
});

type FakeAnalyser = {
  fftSize: number;
  connect: ReturnType<typeof vi.fn>;
  getByteTimeDomainData: ReturnType<typeof vi.fn>;
};

function fakeAudioContext(fillWith: Uint8Array): {
  context: AudioContext;
  analyser: FakeAnalyser;
  source: { connect: ReturnType<typeof vi.fn> };
} {
  const analyser: FakeAnalyser = {
    fftSize: 2048,
    connect: vi.fn(),
    getByteTimeDomainData: vi.fn((data: Uint8Array) => {
      data.set(fillWith);
    }),
  };
  const source = { connect: vi.fn() };
  const context = {
    resume: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    destination: {},
    createMediaStreamSource: vi.fn(() => source),
    createMediaElementSource: vi.fn(() => source),
    createAnalyser: vi.fn(() => analyser),
  } as unknown as AudioContext;
  return { context, analyser, source };
}

describe("createMicrophoneLevelSource", () => {
  it("mede o nível do microfone e fecha o contexto", () => {
    const { context, analyser } = fakeAudioContext(sineBytes(2048));
    const stream = {} as MediaStream;
    const levelSource = createMicrophoneLevelSource(stream, () => context);
    const level = levelSource.getLevel();
    expect(analyser.getByteTimeDomainData).toHaveBeenCalled();
    expect(level).toBeGreaterThan(0.15);
    expect(level).toBeLessThan(0.3);
    levelSource.close();
    expect(context.close).toHaveBeenCalled();
  });

  it("silêncio do microfone é nível 0", () => {
    const { context } = fakeAudioContext(new Uint8Array(2048).fill(128));
    const levelSource = createMicrophoneLevelSource(
      {} as MediaStream,
      () => context,
    );
    expect(levelSource.getLevel()).toBe(0);
  });

  it("não liga o analisador do microfone à saída", () => {
    const { context, analyser } = fakeAudioContext(sineBytes(2048));
    createMicrophoneLevelSource({} as MediaStream, () => context);
    expect(analyser.connect).not.toHaveBeenCalled();
  });

  it("sem Web Audio, devolve fonte silenciosa em vez de quebrar", () => {
    const levelSource = createMicrophoneLevelSource({} as MediaStream, () => {
      throw new Error("AudioContext indisponível");
    });
    expect(levelSource.getLevel()).toBe(0);
    expect(() => levelSource.close()).not.toThrow();
  });
});

describe("createElementLevelSource", () => {
  it("liga o analisador à saída para o áudio continuar audível", () => {
    const { context, analyser, source } = fakeAudioContext(sineBytes(2048));
    const element = {} as HTMLAudioElement;
    const levelSource = createElementLevelSource(element, () => context);
    expect(context.createMediaElementSource).toHaveBeenCalledWith(element);
    expect(source.connect).toHaveBeenCalledWith(analyser);
    expect(analyser.connect).toHaveBeenCalledWith(context.destination);
    expect(levelSource.getLevel()).toBeGreaterThan(0);
  });
});
