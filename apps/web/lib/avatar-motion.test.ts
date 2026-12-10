import { describe, expect, it } from "vitest";
import {
  blinkWeight,
  breathOffset,
  computeIdleMotion,
  headRotation,
  levelToJawOpen,
  smoothJawOpen,
} from "./avatar-motion";

describe("levelToJawOpen", () => {
  it("silêncio é boca fechada", () => {
    expect(levelToJawOpen(0, false)).toBe(0);
  });

  it("nível máximo é boca aberta no máximo", () => {
    expect(levelToJawOpen(1, false)).toBe(1);
  });

  it("nível intermediário é proporcional ao ganho", () => {
    expect(levelToJawOpen(0.25, false)).toBe(0.5);
  });

  it("nível alto abre bem a boca", () => {
    // O RMS real da fala fica em ~0,1–0,4; com ganho 2, um nível alto
    // (0,45) vira `jawOpen` 0,9 — a boca abre bem mais ao falar.
    expect(levelToJawOpen(0.45, false)).toBe(0.9);
  });

  it("satura no máximo a partir de nível 0,5", () => {
    expect(levelToJawOpen(0.5, false)).toBe(1);
    expect(levelToJawOpen(0.75, false)).toBe(1);
  });

  it("nível fora do intervalo é limitado", () => {
    expect(levelToJawOpen(2, false)).toBe(1);
    expect(levelToJawOpen(-0.5, false)).toBe(0);
  });

  it("nível inválido vira silêncio", () => {
    expect(levelToJawOpen(Number.NaN, false)).toBe(0);
  });

  it("movimento reduzido mantém a boca fechada, mesmo com nível alto", () => {
    expect(levelToJawOpen(1, true)).toBe(0);
  });
});

describe("smoothJawOpen", () => {
  it("avança parte do caminho até o alvo a cada quadro", () => {
    expect(smoothJawOpen(0, 1)).toBeCloseTo(0.35, 10);
    expect(smoothJawOpen(1, 0)).toBeCloseTo(0.65, 10);
  });

  it("não se move quando já está no alvo", () => {
    expect(smoothJawOpen(0.5, 0.5)).toBe(0.5);
  });
});

describe("breathOffset", () => {
  it("começa em zero e tem amplitude contida", () => {
    expect(breathOffset(0)).toBe(0);
    expect(Math.abs(breathOffset(1000))).toBeLessThanOrEqual(0.005);
  });

  it("atinge o máximo em um quarto do ciclo", () => {
    expect(breathOffset(1000)).toBeCloseTo(0.005, 10);
  });
});

describe("blinkWeight", () => {
  it("olhos abertos fora da piscada", () => {
    expect(blinkWeight(1000)).toBe(0);
  });

  it("olhos fechados no meio da piscada", () => {
    expect(blinkWeight(70)).toBeCloseTo(1, 10);
  });

  it("a piscada se repete a cada ciclo", () => {
    expect(blinkWeight(3600 + 70)).toBeCloseTo(1, 10);
  });
});

describe("headRotation", () => {
  it("é uma rotação quase parada, voltada para a frente", () => {
    const { yaw, pitch } = headRotation(1000);
    // No close-up, o balanço da cabeça soma com a respiração e vira
    // flutuação — e a cabeça precisa ficar voltada para a câmera, para
    // o usuário (decisão 18): yaw ±0,03 e pitch ±0,01, só um fio de
    // movimento.
    expect(Math.abs(yaw)).toBeLessThanOrEqual(0.03);
    expect(Math.abs(pitch)).toBeLessThanOrEqual(0.01);
  });

  it("começa sem rotação horizontal", () => {
    expect(headRotation(0).yaw).toBe(0);
  });
});

describe("computeIdleMotion", () => {
  it("movimento reduzido é totalmente estático", () => {
    expect(computeIdleMotion(1000, true)).toEqual({
      breath: 0,
      blink: 0,
      yaw: 0,
      pitch: 0,
    });
  });

  it("combina respiração, piscar e cabeça", () => {
    const motion = computeIdleMotion(70, false);
    expect(motion.breath).toBeCloseTo(breathOffset(70), 10);
    expect(motion.blink).toBeCloseTo(1, 10);
    expect(motion.yaw).toBeCloseTo(headRotation(70).yaw, 10);
    expect(motion.pitch).toBeCloseTo(headRotation(70).pitch, 10);
  });
});
