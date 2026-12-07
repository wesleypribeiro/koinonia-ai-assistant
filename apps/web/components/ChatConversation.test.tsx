import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ChatConversation from "./ChatConversation";

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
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
  }

  async function sendText(text: string): Promise<void> {
    fireEvent.change(screen.getByLabelText("Mensagem"), {
      target: { value: text },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByText("Olá! Tudo bem?");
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
    expect(screen.getByRole("status")).toHaveTextContent("Falando…");
    expect(MockAudio.instances).toHaveLength(1);
    expect(MockAudio.instances[0].play).toHaveBeenCalled();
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

  it("mantém a resposta em texto e avisa quando a síntese falha", async () => {
    vi.mocked(fetch).mockImplementation(
      async (url: Parameters<typeof fetch>[0]) => {
        if (String(url).endsWith("/chat")) {
          return jsonResponse({ reply: "Olá! Tudo bem?" });
        }
        if (String(url).endsWith("/synthesize")) {
          return jsonResponse({ detail: "Voz indisponível." }, 503);
        }
        return jsonResponse({}, 200);
      },
    );
    render(<ChatConversation />);
    await sendText("Oi");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Voz indisponível no momento",
    );
    expect(screen.getByText("Olá! Tudo bem?")).toBeInTheDocument();
  });
});
