import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ChatConversation from "./ChatConversation";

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
  play = vi.fn().mockResolvedValue(undefined);
  onended: (() => void) | null = null;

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

describe("ChatConversation", () => {
  beforeEach(() => {
    MockAudio.instances = [];
    MockMediaRecorder.instances = [];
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
  });

  async function finishSpeaking(): Promise<void> {
    await waitFor(() => expect(MockAudio.instances.length).toBe(1));
    act(() => {
      MockAudio.instances[0].onended?.();
    });
    // A conclusão da reprodução é assíncrona: aguarda o status voltar
    // a "idle" antes de enviar a próxima mensagem.
    await waitFor(() =>
      expect(screen.queryByRole("status")).not.toBeInTheDocument(),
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
    expect(screen.getByRole("status")).toHaveTextContent(
      "Falando (parte 1 de 1)…",
    );
    expect(MockAudio.instances).toHaveLength(1);
    expect(MockAudio.instances[0].play).toHaveBeenCalled();
  });

  it("reproduz respostas longas em trechos e mostra a latência", async () => {
    const longReply =
      "Esta é a primeira frase da resposta, longa o suficiente para ocupar um trecho. " +
      "Esta é a segunda frase da resposta, também longa o suficiente para o mesmo trecho. " +
      "Esta é a terceira frase da resposta, que vai para o trecho seguinte da reprodução.";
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
    await sendText("Oi", longReply);
    await waitFor(() => expect(MockAudio.instances.length).toBe(1));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Falando (parte 1 de 2)…",
    );
    expect(
      screen.getByText(/Parte 1 de 2 · síntese .* · RVC 1.2 s/),
    ).toBeInTheDocument();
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
    expect(screen.getByRole("status")).toHaveTextContent(
      "Falando (parte 2 de 2)…",
    );
    act(() => {
      MockAudio.instances[1].onended?.();
    });
    await waitFor(() =>
      expect(screen.queryByRole("status")).not.toBeInTheDocument(),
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
    expect(await screen.findByRole("status")).toHaveTextContent("Ouvindo…");
    fireEvent.click(screen.getByRole("button", { name: "Parar gravação" }));
    await screen.findByText("oi, tudo bem");
    expect(screen.getByText("Olá! Tudo bem?")).toBeInTheDocument();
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

  it("exibe a esfera com o estado de escuta enquanto grava", async () => {
    render(<ChatConversation />);
    expect(
      screen.getByRole("img", { name: "Esfera da assistente — em espera" }),
    ).toHaveAttribute("data-state", "idle");
    fireEvent.click(screen.getByRole("button", { name: "Gravar áudio" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Ouvindo…");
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
});
