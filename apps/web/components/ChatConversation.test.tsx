import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ChatConversation from "./ChatConversation";
import { DEMO_SUGGESTIONS } from "@/lib/demo-script";
import { splitReplyIntoSegments } from "@/lib/sentences";

/**
 * O avatar real precisa de WebGL, que não existe em jsdom — por isso o
 * `LiliAvatar` é falso aqui. Por padrão ele falha ao carregar (como
 * acontece sem o `.glb` real) e o console volta para a esfera; com
 * `shouldFail: false`, o avatar aparece. O carregamento real é testado
 * em `LiliAvatar.test.tsx`.
 */
const mockAvatarControl = vi.hoisted(() => ({ shouldFail: true }));

vi.mock("./LiliAvatar", async () => {
  const { useEffect } = await import("react");
  const STATE_LABEL: Record<string, string> = {
    idle: "Avatar da Lili — em espera",
    listening: "Avatar da Lili — ouvindo",
    processing: "Avatar da Lili — processando",
    speaking: "Avatar da Lili — falando",
  };
  return {
    default: function MockLiliAvatar({
      state,
      onLoadError,
    }: {
      state: string;
      getLevel: () => number;
      onLoadError?: () => void;
    }) {
      useEffect(() => {
        if (mockAvatarControl.shouldFail) {
          onLoadError?.();
        }
      }, [onLoadError]);
      return (
        <div role="img" aria-label={STATE_LABEL[state]} data-state={state} />
      );
    },
  };
});

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? null,
    } as Headers,
    json: async () => body,
    blob: async () => new Blob(["FAKE"], { type: "audio/mpeg" }),
  } as Response;
}

class MockAudio {
  static instances: MockAudio[] = [];
  static playShouldFail = false;
  play = vi.fn().mockImplementation(() => {
    if (MockAudio.playShouldFail) {
      return Promise.reject(new Error("falha de reprodução"));
    }
    return Promise.resolve(undefined);
  });
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(public src: string) {
    MockAudio.instances.push(this);
  }
}

class MockMediaRecorder {
  static instances: MockMediaRecorder[] = [];
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onstop: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn(() => {
    this.ondataavailable?.({ data: new Blob(["audio"]) } as BlobEvent);
    this.onstop?.();
  });

  constructor(public stream: MediaStream) {
    MockMediaRecorder.instances.push(this);
  }
}

/** Configuração dos mocks de áudio, mídia e rede da conversa. */
function setupConversationMocks(): void {
  MockAudio.instances = [];
  MockAudio.playShouldFail = false;
  MockMediaRecorder.instances = [];
  mockAvatarControl.shouldFail = true;
  vi.stubGlobal("Audio", MockAudio);
  vi.stubGlobal("MediaRecorder", MockMediaRecorder);
  URL.createObjectURL = vi.fn(() => "blob:fake-audio");
  URL.revokeObjectURL = vi.fn();
  Object.defineProperty(window.navigator, "mediaDevices", {
    value: {
      getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [] }),
    },
    configurable: true,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      if (String(url).endsWith("/chat")) {
        return jsonResponse({ reply: "Olá! Tudo bem?" });
      }
      if (String(url).endsWith("/transcribe")) {
        return jsonResponse({ text: "oi, tudo bem" });
      }
      if (String(url).endsWith("/synthesize")) {
        return jsonResponse({}, 200);
      }
      throw new Error(`URL inesperada: ${String(url)}`);
    }),
  );
}

describe("ChatConversation", () => {
  const longReply =
    "Esta é a primeira frase da resposta, longa o suficiente para ocupar um trecho. " +
    "Esta é a segunda frase da resposta, também longa o suficiente para o mesmo trecho. " +
    "Esta é a terceira frase da resposta, que vai para o trecho seguinte da reprodução.";

  beforeEach(() => {
    setupConversationMocks();
  });

  async function finishSpeaking(): Promise<void> {
    await waitFor(() => expect(MockAudio.instances.length).toBe(1));
    act(() => {
      MockAudio.instances[0].onended?.();
    });
    // A conclusão da reprodução é assíncrona: aguarda o status voltar
    // a "idle" antes de enviar a próxima mensagem.
    await waitFor(() =>
      expect(
        screen.queryByRole("status", { name: "Estado da conversa" }),
      ).not.toBeInTheDocument(),
    );
  }

  async function sendText(
    text: string,
    expectedReply = "Olá! Tudo bem?",
  ): Promise<void> {
    fireEvent.change(screen.getByLabelText("Mensagem"), {
      target: { value: text },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByText(expectedReply);
  }

  it("envia mensagem de texto e exibe a resposta", async () => {
    render(<ChatConversation />);
    await sendText("Oi, tudo bem?");
    expect(screen.getByText("Oi, tudo bem?")).toBeInTheDocument();
    expect(screen.getByText("Olá! Tudo bem?")).toBeInTheDocument();
  });

  it("exibe o indicador de espera enquanto aguarda a resposta e some quando ela começa", async () => {
    let resolveChat: (response: Response) => void = () => {};
    const chatPending = new Promise<Response>((resolve) => {
      resolveChat = resolve;
    });
    vi.mocked(fetch).mockImplementation(
      async (url: Parameters<typeof fetch>[0]) => {
        if (String(url).endsWith("/chat")) {
          return chatPending;
        }
        if (String(url).endsWith("/synthesize")) {
          return jsonResponse({}, 200);
        }
        return jsonResponse({}, 200);
      },
    );
    render(<ChatConversation />);
    fireEvent.change(screen.getByLabelText("Mensagem"), {
      target: { value: "Oi, tudo bem?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    // Enquanto o /chat não responde, os pontinhos aparecem.
    expect(await screen.findByTestId("typing-indicator")).toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Estado da conversa" }),
    ).toHaveTextContent("Processando…");
    act(() => {
      resolveChat(jsonResponse({ reply: "Olá! Tudo bem?" }));
    });
    // Quando o áudio do primeiro trecho começa, o texto é revelado e
    // os pontinhos somem.
    await screen.findByText("Olá! Tudo bem?");
    expect(screen.queryByTestId("typing-indicator")).not.toBeInTheDocument();
  });

  it("mantém o indicador visível durante a síntese do primeiro trecho", async () => {
    let resolveSynthesize: (response: Response) => void = () => {};
    const synthesizePending = new Promise<Response>((resolve) => {
      resolveSynthesize = resolve;
    });
    vi.mocked(fetch).mockImplementation(
      async (url: Parameters<typeof fetch>[0]) => {
        if (String(url).endsWith("/chat")) {
          return jsonResponse({ reply: "Olá! Tudo bem?" });
        }
        if (String(url).endsWith("/synthesize")) {
          return synthesizePending;
        }
        return jsonResponse({}, 200);
      },
    );
    render(<ChatConversation />);
    fireEvent.change(screen.getByLabelText("Mensagem"), {
      target: { value: "Oi, tudo bem?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    // O /chat já respondeu, mas a síntese do primeiro trecho ainda não:
    // os pontinhos continuam visíveis até o áudio começar.
    await waitFor(() =>
      expect(screen.getByTestId("typing-indicator")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Olá! Tudo bem?")).not.toBeInTheDocument();
    act(() => {
      resolveSynthesize(jsonResponse({}, 200));
    });
    await screen.findByText("Olá! Tudo bem?");
    expect(screen.queryByTestId("typing-indicator")).not.toBeInTheDocument();
  });

  it("exibe o indicador de espera no fluxo de voz, durante a transcrição", async () => {
    let resolveTranscribe: (response: Response) => void = () => {};
    const transcribePending = new Promise<Response>((resolve) => {
      resolveTranscribe = resolve;
    });
    vi.mocked(fetch).mockImplementation(
      async (url: Parameters<typeof fetch>[0]) => {
        if (String(url).endsWith("/transcribe")) {
          return transcribePending;
        }
        if (String(url).endsWith("/chat")) {
          return jsonResponse({ reply: "Olá! Tudo bem?" });
        }
        if (String(url).endsWith("/synthesize")) {
          return jsonResponse({}, 200);
        }
        return jsonResponse({}, 200);
      },
    );
    render(<ChatConversation />);
    fireEvent.click(screen.getByRole("button", { name: "Gravar áudio" }));
    expect(
      await screen.findByRole("status", { name: "Estado da conversa" }),
    ).toHaveTextContent("Ouvindo…");
    // Durante a gravação, ainda não há espera pela resposta.
    expect(screen.queryByTestId("typing-indicator")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Parar gravação" }));
    // Enquanto a transcrição não responde, os pontinhos aparecem.
    expect(await screen.findByTestId("typing-indicator")).toBeInTheDocument();
    act(() => {
      resolveTranscribe(jsonResponse({ text: "oi, tudo bem" }));
    });
    await screen.findByText("Olá! Tudo bem?");
    expect(screen.queryByTestId("typing-indicator")).not.toBeInTheDocument();
  });

  it("envia o histórico da sessão como contexto na segunda mensagem", async () => {
    render(<ChatConversation />);
    await sendText("Meu nome é Wesley.");
    await finishSpeaking();
    await sendText("Qual é o meu nome?");
    await screen.findByText("Qual é o meu nome?");
    const chatCalls = vi
      .mocked(fetch)
      .mock.calls.filter(([url]) => (url as string).endsWith("/chat"));
    expect(chatCalls).toHaveLength(2);
    const secondBody = JSON.parse(
      (chatCalls[1][1] as RequestInit).body as string,
    ) as { history: { role: string; content: string }[] };
    expect(secondBody.history).toContainEqual({
      role: "user",
      content: "Meu nome é Wesley.",
    });
    expect(secondBody.history).toContainEqual({
      role: "assistant",
      content: "Olá! Tudo bem?",
    });
  });

  it("mostra o estado de fala e reproduz o áudio da resposta", async () => {
    render(<ChatConversation />);
    await sendText("Oi");
    expect(
      screen.getByRole("status", { name: "Estado da conversa" }),
    ).toHaveTextContent("Falando (parte 1 de 1)…");
    expect(MockAudio.instances).toHaveLength(1);
    expect(MockAudio.instances[0].play).toHaveBeenCalled();
  });

  it("reproduz respostas longas em trechos e mostra a latência", async () => {
    const segments = splitReplyIntoSegments(longReply);
    expect(segments).toHaveLength(2);
    vi.mocked(fetch).mockImplementation(
      async (url: Parameters<typeof fetch>[0]) => {
        if (String(url).endsWith("/chat")) {
          return jsonResponse({ reply: longReply });
        }
        if (String(url).endsWith("/synthesize")) {
          return jsonResponse({}, 200, {
            "x-koinonia-rvc": "converted",
            "x-koinonia-rvc-segments": "2",
            "x-koinonia-rvc-seconds": "1.20",
          });
        }
        return jsonResponse({}, 200);
      },
    );
    render(<ChatConversation />);
    // O texto do primeiro trecho aparece quando o áudio dele começa a tocar.
    await sendText("Oi", segments[0]);
    await waitFor(() => expect(MockAudio.instances.length).toBe(1));
    expect(
      screen.getByRole("status", { name: "Estado da conversa" }),
    ).toHaveTextContent("Falando (parte 1 de 2)…");
    expect(
      screen.getByText(/Parte 1 de 2 · síntese .* · RVC 1.2 s/),
    ).toBeInTheDocument();
    // O segundo trecho ainda não foi revelado.
    expect(screen.queryByText(segments[1])).not.toBeInTheDocument();
    expect(screen.queryByText(longReply)).not.toBeInTheDocument();
    const synthesizeCalls = () =>
      vi
        .mocked(fetch)
        .mock.calls.filter(([url]) => (url as string).endsWith("/synthesize"));
    expect(synthesizeCalls()).toHaveLength(1);
    act(() => {
      MockAudio.instances[0].onended?.();
    });
    await waitFor(() => expect(MockAudio.instances.length).toBe(2));
    expect(synthesizeCalls()).toHaveLength(2);
    expect(
      screen.getByRole("status", { name: "Estado da conversa" }),
    ).toHaveTextContent("Falando (parte 2 de 2)…");
    // Com o segundo trecho tocando, o texto completo está visível.
    expect(screen.getByText(longReply)).toBeInTheDocument();
    act(() => {
      MockAudio.instances[1].onended?.();
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("status", { name: "Estado da conversa" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("revela o texto restante quando a síntese de um trecho falha", async () => {
    const segments = splitReplyIntoSegments(longReply);
    expect(segments).toHaveLength(2);
    let synthesizeCalls = 0;
    vi.mocked(fetch).mockImplementation(
      async (url: Parameters<typeof fetch>[0]) => {
        if (String(url).endsWith("/chat")) {
          return jsonResponse({ reply: longReply });
        }
        if (String(url).endsWith("/synthesize")) {
          synthesizeCalls += 1;
          if (synthesizeCalls > 1) {
            throw new Error("falha de rede");
          }
          return jsonResponse({}, 200, {
            "x-koinonia-rvc": "converted",
          });
        }
        return jsonResponse({}, 200);
      },
    );
    render(<ChatConversation />);
    await sendText("Oi", segments[0]);
    await waitFor(() => expect(MockAudio.instances.length).toBe(1));
    act(() => {
      MockAudio.instances[0].onended?.();
    });
    // A falha no segundo trecho revela o texto restante e avisa.
    await waitFor(() =>
      expect(screen.getByText(longReply)).toBeInTheDocument(),
    );
    expect(
      screen.getByText(
        "Voz indisponível no momento: a resposta está apenas em texto.",
      ),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("status", { name: "Estado da conversa" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("revela o texto quando a reprodução do áudio falha", async () => {
    MockAudio.playShouldFail = true;
    render(<ChatConversation />);
    fireEvent.change(screen.getByLabelText("Mensagem"), {
      target: { value: "Oi" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    // A falha na reprodução revela o texto e avisa, sem deixar a
    // conversa sem a resposta escrita.
    await waitFor(() =>
      expect(screen.getByText("Olá! Tudo bem?")).toBeInTheDocument(),
    );
    expect(
      screen.getByText(
        "Voz indisponível no momento: a resposta está apenas em texto.",
      ),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("status", { name: "Estado da conversa" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("avisa que a voz personalizada está indisponível e toca o áudio original", async () => {
    vi.mocked(fetch).mockImplementation(
      async (url: Parameters<typeof fetch>[0]) => {
        if (String(url).endsWith("/chat")) {
          return jsonResponse({ reply: "Olá! Tudo bem?" });
        }
        if (String(url).endsWith("/synthesize")) {
          return jsonResponse({}, 200, { "x-koinonia-rvc": "unavailable" });
        }
        return jsonResponse({}, 200);
      },
    );
    render(<ChatConversation />);
    await sendText("Oi");
    await waitFor(() => expect(MockAudio.instances.length).toBe(1));
    expect(
      screen.getByText(
        "Voz personalizada indisponível no momento — usando a voz padrão.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Olá! Tudo bem?")).toBeInTheDocument();
  });

  it("grava áudio, transcreve e envia a transcrição como mensagem", async () => {
    render(<ChatConversation />);
    fireEvent.click(screen.getByRole("button", { name: "Gravar áudio" }));
    expect(
      await screen.findByRole("status", { name: "Estado da conversa" }),
    ).toHaveTextContent("Ouvindo…");
    fireEvent.click(screen.getByRole("button", { name: "Parar gravação" }));
    await screen.findByText("oi, tudo bem");
    // A resposta aparece quando o áudio dela começa a tocar.
    await screen.findByText("Olá! Tudo bem?");
  });

  it("mostra erro do LLM e mantém a mensagem e o histórico", async () => {
    vi.mocked(fetch).mockImplementation(
      async (url: Parameters<typeof fetch>[0]) => {
        if (String(url).endsWith("/chat")) {
          return jsonResponse(
            { detail: "OPENAI_API_KEY não configurada no backend." },
            503,
          );
        }
        return jsonResponse({}, 200);
      },
    );
    render(<ChatConversation />);
    fireEvent.change(screen.getByLabelText("Mensagem"), {
      target: { value: "Oi, tudo bem?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "OPENAI_API_KEY não configurada no backend.",
    );
    expect(screen.getByText("Oi, tudo bem?")).toBeInTheDocument();
    expect(screen.queryByText("Olá! Tudo bem?")).not.toBeInTheDocument();
  });

  it("exibe o avatar da Lili quando o modelo carrega", async () => {
    mockAvatarControl.shouldFail = false;
    render(<ChatConversation />);
    expect(
      await screen.findByRole("img", {
        name: "Avatar da Lili — em espera",
      }),
    ).toHaveAttribute("data-state", "idle");
    expect(
      screen.queryByRole("img", {
        name: "Esfera da assistente — em espera",
      }),
    ).not.toBeInTheDocument();
  });

  it("volta para a esfera quando o avatar falha ao carregar", async () => {
    render(<ChatConversation />);
    expect(
      await screen.findByRole("img", {
        name: "Esfera da assistente — em espera",
      }),
    ).toHaveAttribute("data-state", "idle");
    expect(
      screen.queryByRole("img", { name: "Avatar da Lili — em espera" }),
    ).not.toBeInTheDocument();
  });

  it("exibe a esfera com o estado de escuta enquanto grava", async () => {
    render(<ChatConversation />);
    expect(
      await screen.findByRole("img", {
        name: "Esfera da assistente — em espera",
      }),
    ).toHaveAttribute("data-state", "idle");
    fireEvent.click(screen.getByRole("button", { name: "Gravar áudio" }));
    expect(
      await screen.findByRole("status", { name: "Estado da conversa" }),
    ).toHaveTextContent("Ouvindo…");
    expect(
      screen.getByRole("img", { name: "Esfera da assistente — ouvindo" }),
    ).toHaveAttribute("data-state", "listening");
  });

  it("exibe a esfera com o estado de fala enquanto reproduz", async () => {
    render(<ChatConversation />);
    await sendText("Oi");
    expect(
      screen.getByRole("img", { name: "Esfera da assistente — falando" }),
    ).toHaveAttribute("data-state", "speaking");
  });

  it("histórico é uma área rolável que acompanha a mensagem mais recente", async () => {
    render(<ChatConversation />);
    const history = screen.getByRole("list", {
      name: "Histórico da sessão",
    });
    Object.defineProperty(history, "scrollHeight", {
      value: 500,
      configurable: true,
    });
    await sendText("Oi, tudo bem?");
    expect(history.scrollTop).toBe(500);
  });

  it("não exibe o painel de demonstração fora do modo de gravação", () => {
    render(<ChatConversation />);
    expect(
      screen.queryByRole("region", {
        name: "Sugestões para a demonstração",
      }),
    ).not.toBeInTheDocument();
  });

  it("exibe o painel de demonstração em modo de gravação", () => {
    render(<ChatConversation recording />);
    expect(
      screen.getByRole("region", {
        name: "Sugestões para a demonstração",
      }),
    ).toBeInTheDocument();
    for (const suggestion of DEMO_SUGGESTIONS) {
      expect(
        screen.getByRole("button", { name: suggestion }),
      ).toBeInTheDocument();
    }
  });

  it("envia a sugestão como mensagem ao clicar nela em modo de gravação", async () => {
    render(<ChatConversation recording />);
    fireEvent.click(screen.getByRole("button", { name: DEMO_SUGGESTIONS[0] }));
    // O texto aparece no botão de sugestão e na mensagem enviada; a
    // asserção olha só o histórico para não confundir os dois.
    const history = screen.getByRole("list", {
      name: "Histórico da sessão",
    });
    expect(within(history).getByText(DEMO_SUGGESTIONS[0])).toBeInTheDocument();
    await screen.findByText("Olá! Tudo bem?");
  });
});

describe("ChatConversation com ativação por voz", () => {
  beforeEach(() => {
    setupConversationMocks();
  });

  /**
   * Motor falso para o fluxo de ativação: detecção simulada, sem
   * microfone e sem modelo real. A ativação dispara o mesmo fluxo do
   * botão "Gravar áudio" (gravar → /transcribe → /chat → /synthesize
   * → tocar por trechos).
   */
  type FakeEngineControl = {
    engine: import("@/lib/wake-word").WakeWordEngine;
    emit: () => void;
  };

  function createFakeEngine(): FakeEngineControl {
    const listeners = new Set<
      (d: import("@/lib/wake-word").WakeWordDetection) => void
    >();
    const engine = {
      name: "fake",
      wakeWord: "Lili",
      available: true,
      unavailableReason: null,
      listening: false,
      start: vi.fn(async () => {
        engine.listening = true;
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
    } as unknown as import("@/lib/wake-word").WakeWordEngine & {
      listening: boolean;
    };
    return {
      engine,
      emit: () => {
        for (const listener of listeners) {
          listener({ score: 0.9, threshold: 0.5, detectedAt: 0 });
        }
      },
    };
  }

  async function enableListening(): Promise<void> {
    fireEvent.click(
      screen.getByRole("button", { name: "Ligar a escuta por voz" }),
    );
    await screen.findByText("Ouvindo por “Lili…”");
  }

  async function sendText(
    text: string,
    expectedReply = "Olá! Tudo bem?",
  ): Promise<void> {
    fireEvent.change(screen.getByLabelText("Mensagem"), {
      target: { value: text },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByText(expectedReply);
  }

  it("grava só a cópia após ativar, sem reabrir o microfone em segundo plano", async () => {
    const control = createFakeEngine();
    const stop = vi.fn();
    const copy = { getTracks: () => [{ stop }] } as unknown as MediaStream;
    control.engine.cloneStream = vi.fn(() => copy);
    render(<ChatConversation wakeWordEngine={control.engine} />);
    await enableListening();
    expect(control.engine.cloneStream).not.toHaveBeenCalled();
    act(() => control.emit());
    expect(MockMediaRecorder.instances[0].stream).toBe(copy);
    expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Desligar a escuta por voz" }),
    );
    expect(stop).toHaveBeenCalledTimes(1);
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(([url]) => String(url).endsWith("/transcribe")),
    ).toBe(false);
  });

  it("ativação por voz inicia o mesmo fluxo da gravação por botão", async () => {
    const control = createFakeEngine();
    render(<ChatConversation wakeWordEngine={control.engine} />);
    await enableListening();
    act(() => {
      control.emit();
    });
    // A detecção inicia a gravação: o estado da conversa é "Ouvindo…"
    // e o indicador de escuta é "Ouvindo você…".
    expect(
      await screen.findByRole("status", { name: "Estado da conversa" }),
    ).toHaveTextContent("Ouvindo…");
    expect(
      screen.getByRole("status", { name: "Estado da escuta" }),
    ).toHaveTextContent("Ouvindo você…");
    fireEvent.click(screen.getByRole("button", { name: "Parar gravação" }));
    await screen.findByText("oi, tudo bem");
    await screen.findByText("Olá! Tudo bem?");
    const transcribeCalls = vi
      .mocked(fetch)
      .mock.calls.filter(([url]) => (url as string).endsWith("/transcribe"));
    expect(transcribeCalls).toHaveLength(1);
  });

  it("botão e texto continuam funcionando com a escuta desligada", async () => {
    render(<ChatConversation wakeWordEngine={null} />);
    expect(
      screen.queryByRole("button", { name: "Ligar a escuta por voz" }),
    ).not.toBeInTheDocument();
    await sendText("Oi, tudo bem?");
    expect(screen.getByText("Olá! Tudo bem?")).toBeInTheDocument();
  });

  it("silêncio após a ativação cancela a gravação sem chamar o backend", async () => {
    const control = createFakeEngine();
    render(<ChatConversation wakeWordEngine={control.engine} />);
    await enableListening();
    // Temporizadores falsos antes da ativação: o intervalo de silêncio
    // é criado na ativação e precisa ser falso para avançar no teste.
    vi.useFakeTimers();
    try {
      act(() => {
        control.emit();
      });
      // A gravação começa por microtarefas (getUserMedia falso): o
      // `act` vazio as drena sem precisar de temporizadores reais.
      await act(async () => {});
      expect(
        screen.getByRole("status", { name: "Estado da conversa" }),
      ).toHaveTextContent("Ouvindo…");
      await act(async () => {
        vi.advanceTimersByTime(8000);
      });
      // A gravação foi cancelada sem transcrever: o backend não foi
      // chamado e a conversa voltou para a espera.
      const transcribeCalls = vi
        .mocked(fetch)
        .mock.calls.filter(([url]) => (url as string).endsWith("/transcribe"));
      expect(transcribeCalls).toHaveLength(0);
      expect(
        screen.queryByRole("status", { name: "Estado da conversa" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("status", { name: "Estado da escuta" }),
      ).toHaveTextContent("Ouvindo por “Lili…”");
    } finally {
      vi.useRealTimers();
    }
  });
});
