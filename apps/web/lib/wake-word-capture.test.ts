import { describe, expect, it, vi } from "vitest";
import { createMicrophoneCapture } from "./wake-word-capture";

/**
 * A captura real usa `getUserMedia` + `AudioWorklet`, que não existem
 * em jsdom — por isso os dois são falsos aqui. O caminho real é
 * exercitado no navegador (verificação 5.5 da change).
 */

class FakeTrack {
  stop = vi.fn();
}

class FakeWorkletNode {
  port: { onmessage: ((event: MessageEvent) => void) | null } = {
    onmessage: null,
  };
  disconnect = vi.fn();
}

class FakeAudioContext {
  sampleRate = 16000;
  audioWorklet = { addModule: vi.fn().mockResolvedValue(undefined) };
  createMediaStreamSource = vi.fn(() => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
  }));
  close = vi.fn().mockResolvedValue(undefined);
  node = new FakeWorkletNode();
}

describe("createMicrophoneCapture", () => {
  it("pede o microfone a 16 kHz mono e entrega os quadros", async () => {
    const tracks = [new FakeTrack()];
    const copy = { getTracks: () => [new FakeTrack()] };
    const getUserMedia = vi.fn().mockResolvedValue({
      active: true,
      clone: () => copy,
      getTracks: () => tracks,
    });
    const context = new FakeAudioContext();
    const AudioWorkletNodeStub = vi.fn(function () {
      return context.node;
    });
    vi.stubGlobal("AudioWorkletNode", AudioWorkletNodeStub);
    const capture = createMicrophoneCapture({
      getUserMedia,
      createAudioContext: () => context as unknown as AudioContext,
    });
    const received: Float32Array[] = [];
    await capture.start((samples, rate) => {
      received.push(samples);
      expect(rate).toBe(16000);
    });
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { sampleRate: 16000, channelCount: 1 },
    });
    expect(context.audioWorklet.addModule).toHaveBeenCalledWith(
      "/wake-word/capture.js",
    );
    expect(AudioWorkletNodeStub).toHaveBeenCalledWith(
      context,
      "wake-word-capture",
    );
    const frame = new Float32Array([0.1, 0.2]);
    context.node.port.onmessage?.({ data: frame } as MessageEvent);
    expect(received).toEqual([frame]);
    expect(capture.cloneStream?.()).toBe(copy);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    capture.stop();
    expect(capture.cloneStream?.()).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it("fecha o contexto e para as trilhas ao parar", async () => {
    const tracks = [new FakeTrack(), new FakeTrack()];
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => tracks });
    const context = new FakeAudioContext();
    vi.stubGlobal(
      "AudioWorkletNode",
      vi.fn(function () {
        return context.node;
      }),
    );
    const capture = createMicrophoneCapture({
      getUserMedia,
      createAudioContext: () => context as unknown as AudioContext,
    });
    await capture.start(() => undefined);
    capture.stop();
    expect(context.node.disconnect).toHaveBeenCalled();
    expect(context.close).toHaveBeenCalled();
    for (const track of tracks) {
      expect(track.stop).toHaveBeenCalled();
    }
    vi.unstubAllGlobals();
  });

  it("libera o microfone quando o worklet falha", async () => {
    const tracks = [new FakeTrack()];
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => tracks });
    const context = new FakeAudioContext();
    context.audioWorklet.addModule = vi
      .fn()
      .mockRejectedValue(new Error("sem worklet"));
    const capture = createMicrophoneCapture({
      getUserMedia,
      createAudioContext: () => context as unknown as AudioContext,
    });
    await expect(capture.start(() => undefined)).rejects.toThrow("sem worklet");
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(context.close).toHaveBeenCalled();
  });
});

it("libera uma permissão recebida depois de desligar", async () => {
  const track = new FakeTrack();
  const createAudioContext = vi.fn();
  const capture = createMicrophoneCapture({
    getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [track] }),
    createAudioContext,
  });
  const pending = capture.start(vi.fn());
  capture.stop();
  await pending;
  expect(track.stop).toHaveBeenCalledOnce();
  expect(createAudioContext).not.toHaveBeenCalled();
});
