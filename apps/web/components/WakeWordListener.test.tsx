import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WakeWordListener, { type ConversationStatus } from "./WakeWordListener";
import type { WakeWordDetection, WakeWordEngine } from "@/lib/wake-word";

/**
 * Motor falso: detecção simulada, sem microfone e sem modelo real.
 * Todos os estados, a pausa durante a fala, o retorno por silêncio e
 * o desligamento total são exercitados aqui.
 */

type FakeEngineControl = {
  engine: WakeWordEngine;
  emit: (detection?: WakeWordDetection) => void;
};

function createFakeEngine(availableAfterStart = true): FakeEngineControl {
  const listeners = new Set<(d: WakeWordDetection) => void>();
  const engine = {
    name: "fake",
    wakeWord: "Lili",
    available: false,
    unavailableReason: null as string | null,
    listening: false,
    start: vi.fn(async () => {
      engine.available = availableAfterStart;
      engine.unavailableReason = availableAfterStart
        ? null
        : "Modelo da palavra não encontrado em /wake-word/lili.onnx";
      engine.listening = availableAfterStart;
    }),
    stop: vi.fn(async () => {
      engine.listening = false;
    }),
    setPaused: vi.fn(),
    onDetection: vi.fn((listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }),
  } as unknown as WakeWordEngine & {
    available: boolean;
    unavailableReason: string | null;
    listening: boolean;
  };
  return {
    engine,
    emit: (detection = { score: 0.9, threshold: 0.5, detectedAt: 0 }) => {
      for (const listener of listeners) {
        listener(detection);
      }
    },
  };
}

describe("WakeWordListener", () => {
  const onWakeWord = vi.fn();
  const onActivationTimeout = vi.fn();

  function renderListener(
    control: FakeEngineControl,
    status: ConversationStatus = "idle",
    getAudioLevel: () => number = () => 0,
  ) {
    return render(
      <WakeWordListener
        engine={control.engine}
        conversationStatus={status}
        onWakeWord={onWakeWord}
        onActivationTimeout={onActivationTimeout}
        getAudioLevel={getAudioLevel}
      />,
    );
  }

  beforeEach(() => {
    onWakeWord.mockClear();
    onActivationTimeout.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("começa desligada, com o indicador em texto e o botão de ligar", () => {
    const control = createFakeEngine();
    renderListener(control);
    expect(screen.getByRole("status")).toHaveTextContent("Escuta desligada");
    expect(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(control.engine.start).not.toHaveBeenCalled();
  });

  it("liga a escuta e mostra que está ouvindo por “Lili…”", async () => {
    const control = createFakeEngine();
    renderListener(control);
    fireEvent.click(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    );
    expect(await screen.findByText("Ouvindo por “Lili…”")).toBeInTheDocument();
    expect(control.engine.start).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Desligar a escuta por voz" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("mostra o motivo quando o motor está indisponível", async () => {
    const control = createFakeEngine(false);
    renderListener(control);
    fireEvent.click(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Modelo da palavra não encontrado",
    );
    expect(screen.getByRole("status")).toHaveTextContent("Escuta desligada");
    expect(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("ao detectar, chama onWakeWord e mostra que está ouvindo você", async () => {
    const control = createFakeEngine();
    const { rerender } = renderListener(control);
    fireEvent.click(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    );
    await screen.findByText("Ouvindo por “Lili…”");
    act(() => {
      control.emit();
    });
    expect(onWakeWord).toHaveBeenCalledTimes(1);
    rerender(
      <WakeWordListener
        engine={control.engine}
        conversationStatus="listening"
        onWakeWord={onWakeWord}
        onActivationTimeout={onActivationTimeout}
        getAudioLevel={() => 0}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Ouvindo você…");
  });

  it("mostra “Conversando…” enquanto processa ou fala", async () => {
    const control = createFakeEngine();
    const { rerender } = renderListener(control);
    fireEvent.click(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    );
    await screen.findByText("Ouvindo por “Lili…”");
    rerender(
      <WakeWordListener
        engine={control.engine}
        conversationStatus="processing"
        onWakeWord={onWakeWord}
        onActivationTimeout={onActivationTimeout}
        getAudioLevel={() => 0}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Conversando…");
    rerender(
      <WakeWordListener
        engine={control.engine}
        conversationStatus="speaking"
        onWakeWord={onWakeWord}
        onActivationTimeout={onActivationTimeout}
        getAudioLevel={() => 0}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Conversando…");
  });

  it("volta a ouvir quando a conversa termina", async () => {
    const control = createFakeEngine();
    const { rerender } = renderListener(control, "idle");
    fireEvent.click(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    );
    await screen.findByText("Ouvindo por “Lili…”");
    act(() => {
      control.emit();
    });
    rerender(
      <WakeWordListener
        engine={control.engine}
        conversationStatus="speaking"
        onWakeWord={onWakeWord}
        onActivationTimeout={onActivationTimeout}
        getAudioLevel={() => 0}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Conversando…");
    rerender(
      <WakeWordListener
        engine={control.engine}
        conversationStatus="idle"
        onWakeWord={onWakeWord}
        onActivationTimeout={onActivationTimeout}
        getAudioLevel={() => 0}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Ouvindo por “Lili…”");
  });

  it("gravação manual sem ativação mostra “Conversando…”", async () => {
    const control = createFakeEngine();
    const { rerender } = renderListener(control);
    fireEvent.click(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    );
    await screen.findByText("Ouvindo por “Lili…”");
    rerender(
      <WakeWordListener
        engine={control.engine}
        conversationStatus="listening"
        onWakeWord={onWakeWord}
        onActivationTimeout={onActivationTimeout}
        getAudioLevel={() => 0}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Conversando…");
    expect(onWakeWord).not.toHaveBeenCalled();
  });

  it("pausa a detecção durante a fala e retoma na espera", async () => {
    const control = createFakeEngine();
    const { rerender } = renderListener(control);
    fireEvent.click(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    );
    await screen.findByText("Ouvindo por “Lili…”");
    expect(control.engine.setPaused).toHaveBeenLastCalledWith(false);
    rerender(
      <WakeWordListener
        engine={control.engine}
        conversationStatus="speaking"
        onWakeWord={onWakeWord}
        onActivationTimeout={onActivationTimeout}
        getAudioLevel={() => 0}
      />,
    );
    expect(control.engine.setPaused).toHaveBeenLastCalledWith(true);
    rerender(
      <WakeWordListener
        engine={control.engine}
        conversationStatus="idle"
        onWakeWord={onWakeWord}
        onActivationTimeout={onActivationTimeout}
        getAudioLevel={() => 0}
      />,
    );
    expect(control.engine.setPaused).toHaveBeenLastCalledWith(false);
  });

  it("desligar para o motor e libera o microfone", async () => {
    const control = createFakeEngine();
    renderListener(control);
    fireEvent.click(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    );
    await screen.findByText("Ouvindo por “Lili…”");
    fireEvent.click(
      screen.getByRole("button", { name: "Desligar a escuta por voz" }),
    );
    expect(await screen.findByText("Escuta desligada")).toBeInTheDocument();
    expect(control.engine.stop).toHaveBeenCalled();
  });

  it("sem voz por ~8 s após a ativação, cancela e volta a ouvir", async () => {
    const control = createFakeEngine();
    const { rerender } = renderListener(control, "idle", () => 0);
    fireEvent.click(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    );
    await screen.findByText("Ouvindo por “Lili…”");
    // Temporizadores falsos só a partir daqui: o `findByText` acima
    // precisa dos temporizadores reais para aguardar a escuta ligar.
    vi.useFakeTimers();
    act(() => {
      control.emit();
    });
    rerender(
      <WakeWordListener
        engine={control.engine}
        conversationStatus="listening"
        onWakeWord={onWakeWord}
        onActivationTimeout={onActivationTimeout}
        getAudioLevel={() => 0}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Ouvindo você…");
    await act(async () => {
      vi.advanceTimersByTime(8000);
    });
    expect(onActivationTimeout).toHaveBeenCalledTimes(1);
    rerender(
      <WakeWordListener
        engine={control.engine}
        conversationStatus="idle"
        onWakeWord={onWakeWord}
        onActivationTimeout={onActivationTimeout}
        getAudioLevel={() => 0}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Ouvindo por “Lili…”");
  });

  it("voz no microfone reinicia o tempo de silêncio", async () => {
    const control = createFakeEngine();
    let level = 0.5;
    const { rerender } = renderListener(control, "idle", () => level);
    fireEvent.click(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    );
    await screen.findByText("Ouvindo por “Lili…”");
    // Temporizadores falsos só a partir daqui: o `findByText` acima
    // precisa dos temporizadores reais para aguardar a escuta ligar.
    vi.useFakeTimers();
    act(() => {
      control.emit();
    });
    rerender(
      <WakeWordListener
        engine={control.engine}
        conversationStatus="listening"
        onWakeWord={onWakeWord}
        onActivationTimeout={onActivationTimeout}
        getAudioLevel={() => level}
      />,
    );
    // 7 s com voz: o temporizador não dispara.
    await act(async () => {
      vi.advanceTimersByTime(7000);
    });
    expect(onActivationTimeout).not.toHaveBeenCalled();
    // A voz para: 8 s de silêncio disparam o cancelamento.
    level = 0;
    await act(async () => {
      vi.advanceTimersByTime(8000);
    });
    expect(onActivationTimeout).toHaveBeenCalledTimes(1);
  });
});

it("encerra um pedido uma única vez após a pausa e sincroniza o shell", async () => {
  const control = createFakeEngine(),
    end = vi.fn(),
    cancel = vi.fn(),
    invoke = vi.fn().mockResolvedValue("on");
  vi.stubGlobal("__TAURI_INTERNALS__", { invoke });
  let level = 0.3;
  const props = {
    engine: control.engine,
    onWakeWord: vi.fn(),
    onSpeechEnd: end,
    onActivationTimeout: cancel,
    getAudioLevel: () => level,
  };
  const { rerender, unmount } = render(
    <WakeWordListener {...props} conversationStatus="idle" />,
  );
  try {
    await act(async () =>
      fireEvent.click(
        screen.getByRole("button", { name: "Ligar a escuta por voz" }),
      ),
    );
    expect(invoke).toHaveBeenCalledWith("set_listening", { listening: true });
    vi.useFakeTimers();
    act(() => control.emit());
    rerender(<WakeWordListener {...props} conversationStatus="listening" />);
    act(() => {
      vi.advanceTimersByTime(400);
      level = 0;
      vi.advanceTimersByTime(1000);
    });
    expect(end).not.toHaveBeenCalled();
    act(() => {
      level = 0.4;
      vi.advanceTimersByTime(400);
      level = 0;
      vi.advanceTimersByTime(1500);
    });
    expect(end).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(end).toHaveBeenCalledTimes(1);
    expect(cancel).not.toHaveBeenCalled();
    await act(async () => unmount());
    expect(invoke).toHaveBeenLastCalledWith("set_listening", {
      listening: false,
    });
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("encerra pela duração de áudio sem esperar timers de uma página oculta", async () => {
  const control = createFakeEngine();
  let tick: (level: number) => void = () => {};
  const off = vi.fn(),
    end = vi.fn();
  control.engine.onLevel = (fn) => {
    tick = fn;
    return off;
  };
  const props = {
    engine: control.engine,
    onWakeWord: vi.fn(),
    onActivationTimeout: vi.fn(),
    onSpeechEnd: end,
  };
  const view = render(
    <WakeWordListener {...props} conversationStatus="idle" />,
  );
  await act(async () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    ),
  );
  act(() => control.emit());
  view.rerender(<WakeWordListener {...props} conversationStatus="listening" />);
  act(() => {
    tick(0.1);
    tick(0.1);
    for (let i = 0; i < 12; i++) tick(0);
  });
  expect(end).not.toHaveBeenCalled();
  act(() => {
    tick(0);
    tick(0);
  });
  expect(end).toHaveBeenCalledTimes(1);
  expect(off).toHaveBeenCalled();
  view.unmount();
});

it("o controle da bandeja inicia e cancela pelo mesmo botão, sem anunciar sucesso em falha", async () => {
  const invoke = vi.fn().mockResolvedValue("off");
  vi.stubGlobal("__TAURI_INTERNALS__", { invoke });
  const toggle = () =>
    document.getElementById("lili-listening-toggle")!.click();
  try {
    const failed = createFakeEngine(false);
    const unavailable = render(
      <WakeWordListener
        engine={failed.engine}
        conversationStatus="idle"
        onWakeWord={vi.fn()}
        onActivationTimeout={vi.fn()}
      />,
    );
    await act(async () => toggle());
    expect(invoke).not.toHaveBeenCalledWith("set_listening", {
      listening: true,
    });
    unavailable.unmount();
    const control = createFakeEngine();
    const cancel = vi.fn();
    const view = render(
      <WakeWordListener
        engine={control.engine}
        conversationStatus="idle"
        onWakeWord={vi.fn()}
        onActivationTimeout={cancel}
      />,
    );
    await act(async () => toggle());
    expect(invoke).toHaveBeenLastCalledWith("set_listening", {
      listening: true,
    });
    act(() => control.emit());
    await act(async () => toggle());
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenLastCalledWith("set_listening", {
      listening: false,
    });
    view.unmount();
  } finally {
    vi.unstubAllGlobals();
  }
});
