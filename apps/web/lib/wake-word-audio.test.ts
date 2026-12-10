import { describe, expect, it } from "vitest";
import {
  floatToInt16,
  resampleToSampleRate,
  SampleAccumulator,
} from "./wake-word-audio";

describe("floatToInt16", () => {
  it("converte silêncio em zeros e escala cheia em ±32767", () => {
    const out = floatToInt16(new Float32Array([0, 1, -1, 0.5, -0.5]));
    expect(Array.from(out)).toEqual([0, 32767, -32768, 16383, -16384]);
  });

  it("limita valores fora de -1..1 em vez de estourar", () => {
    const out = floatToInt16(new Float32Array([2, -2]));
    expect(Array.from(out)).toEqual([32767, -32768]);
  });
});

describe("resampleToSampleRate", () => {
  it("devolve as mesmas amostras quando as taxas são iguais", () => {
    const samples = new Float32Array([0.1, 0.2, 0.3]);
    expect(resampleToSampleRate(samples, 16000, 16000)).toBe(samples);
  });

  it("reduz 48 kHz para 16 kHz (3 amostras viram 1)", () => {
    const samples = new Float32Array([0, 0.5, 1, 0.5, 0, -0.5]);
    const out = resampleToSampleRate(samples, 48000, 16000);
    expect(out.length).toBe(2);
    expect(out[0]).toBeCloseTo(0);
    expect(out[1]).toBeCloseTo(0.5);
  });

  it("interpola linearmente entre amostras vizinhas", () => {
    const samples = new Float32Array([0, 1]);
    const out = resampleToSampleRate(samples, 32000, 16000);
    expect(out.length).toBe(1);
    expect(out[0]).toBeCloseTo(0);
  });
});

describe("SampleAccumulator", () => {
  it("junta quadros curtos até formar trechos de 1280 amostras", () => {
    const acc = new SampleAccumulator();
    const first = acc.push(new Float32Array(128).fill(1), 1280);
    expect(first).toHaveLength(0);
    expect(acc.pendingCount).toBe(128);
    const chunks = acc.push(new Float32Array(1280).fill(2), 1280);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].length).toBe(1280);
    expect(chunks[0][0]).toBe(1);
    expect(chunks[0][127]).toBe(1);
    expect(chunks[0][128]).toBe(2);
    expect(acc.pendingCount).toBe(128);
  });

  it("forma vários trechos de uma só vez quando recebe áudio longo", () => {
    const acc = new SampleAccumulator();
    const chunks = acc.push(new Float32Array(2560).fill(0.5), 1280);
    expect(chunks).toHaveLength(2);
    expect(acc.pendingCount).toBe(0);
  });

  it("descarta o resto guardado ao limpar", () => {
    const acc = new SampleAccumulator();
    acc.push(new Float32Array(100), 1280);
    acc.clear();
    expect(acc.pendingCount).toBe(0);
  });
});
