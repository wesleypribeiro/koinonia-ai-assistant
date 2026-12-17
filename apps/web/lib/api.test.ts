import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  ApiError,
  fetchHealthStatus,
  fetchTasks,
  sendChatMessage,
  synthesizeSpeech,
  transcribeAudio,
} from "./api";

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

describe("api do backend de conversa", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal("fetch", vi.fn());
  });

  it("envia mensagem e histórico ao chat e devolve a resposta", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(jsonResponse({ reply: "Olá! Tudo bem?" }));
    const result = await sendChatMessage(
      [{ role: "user", content: "Oi" }],
      "Tudo bem?",
    );
    expect(result.reply).toBe("Olá! Tudo bem?");
    // Backend sem o campo actions: lista vazia.
    expect(result.actions).toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/chat",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          message: "Tudo bem?",
          history: [{ role: "user", content: "Oi" }],
        }),
      }),
    );
  });

  it("devolve as ações executadas na resposta do chat", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        reply: "Adicionei comprar leite na lista.",
        actions: [
          { tool: "criar_tarefa", summary: "Tarefa criada: comprar leite" },
        ],
      }),
    );
    const result = await sendChatMessage([], "Adiciona comprar leite");
    expect(result.actions).toEqual([
      { tool: "criar_tarefa", summary: "Tarefa criada: comprar leite" },
    ]);
  });

  it("consulta a lista local de tarefas", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        tarefas: [
          {
            id: "t-1",
            titulo: "comprar leite",
            vencimento: null,
            concluida: false,
            criada_em: "2026-12-17T00:23:00-03:00",
            concluida_em: null,
          },
        ],
      }),
    );
    const tasks = await fetchTasks();
    expect(tasks).toEqual([
      {
        id: "t-1",
        titulo: "comprar leite",
        vencimento: null,
        concluida: false,
        criadaEm: "2026-12-17T00:23:00-03:00",
        concluidaEm: null,
      },
    ]);
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      "http://localhost:8000/tasks",
    );
  });

  it("rejeita lista de tarefas em formato inesperado", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ tarefas: "não" }));
    await expect(fetchTasks()).rejects.toThrow(ApiError);
  });

  it("transforma erro do chat em ApiError com o detalhe do backend", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse(
        { detail: "OPENAI_API_KEY não configurada no backend." },
        503,
      ),
    );
    await expect(sendChatMessage([], "Oi")).rejects.toThrow(ApiError);
    await expect(sendChatMessage([], "Oi")).rejects.toThrow(
      "OPENAI_API_KEY não configurada no backend.",
    );
  });

  it("envia o áudio e devolve a transcrição", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ text: "oi, tudo bem" }));
    const text = await transcribeAudio(
      new Blob(["audio"], { type: "audio/webm" }),
    );
    expect(text).toBe("oi, tudo bem");
    const [, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(init.body).toBeInstanceOf(FormData);
  });

  it("devolve o blob de áudio da síntese com os metadados do RVC", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({}, 200, {
        "x-koinonia-rvc": "converted",
        "x-koinonia-rvc-segments": "3",
        "x-koinonia-rvc-seconds": "1.50",
      }),
    );
    const result = await synthesizeSpeech("Olá, tudo bem?");
    expect(result.audio).toBeInstanceOf(Blob);
    expect(result.audio.type).toBe("audio/mpeg");
    expect(result.rvcStatus).toBe("converted");
    expect(result.segments).toBe(3);
    expect(result.rvcSeconds).toBe(1.5);
  });

  it("devolve valores padrão quando os cabeçalhos do RVC não existem", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({}, 200));
    const result = await synthesizeSpeech("Olá, tudo bem?");
    expect(result.rvcStatus).toBe("disabled");
    expect(result.segments).toBe(1);
    expect(result.rvcSeconds).toBeNull();
  });

  it("consulta a saúde do backend e devolve o estado do RVC", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        status: "ok",
        service: "koinonia-ai-assistant",
        environment: "test",
        rvc: {
          available: true,
          reason: null,
          provider: "rvc-local",
          model: "Eric_Cartman_PTBR",
        },
      }),
    );
    const health = await fetchHealthStatus();
    expect(health.rvc.available).toBe(true);
    expect(health.rvc.provider).toBe("rvc-local");
    expect(health.rvc.model).toBe("Eric_Cartman_PTBR");
    expect(health.rvc.fallbackReason).toBeNull();
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      "http://localhost:8000/health",
    );
  });

  it("devolve o motivo do fallback quando o principal caiu", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        status: "ok",
        service: "koinonia-ai-assistant",
        environment: "test",
        rvc: {
          available: true,
          reason: null,
          provider: "rvc-local",
          model: "Eric_Cartman_PTBR",
          fallback_reason:
            "Provedor rvc-colab indisponível: Endpoint do Colab não configurado.",
        },
      }),
    );
    const health = await fetchHealthStatus();
    expect(health.rvc.provider).toBe("rvc-local");
    expect(health.rvc.fallbackReason).toBe(
      "Provedor rvc-colab indisponível: Endpoint do Colab não configurado.",
    );
  });

  it("rejeita resposta de saúde em formato inesperado", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ status: "ok" }));
    await expect(fetchHealthStatus()).rejects.toThrow(ApiError);
  });

  it("transforma erro da síntese em ApiError", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ detail: "Voz indisponível." }, 503),
    );
    await expect(synthesizeSpeech("Olá")).rejects.toThrow("Voz indisponível.");
  });

  it("usa o endereço do backend configurado na interface", async () => {
    const { setApiBaseUrl } = await import("./config");
    setApiBaseUrl("http://192.168.1.10:8000");
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ reply: "Olá!" }));
    await sendChatMessage([], "Oi");
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      "http://192.168.1.10:8000/chat",
      expect.objectContaining({ method: "POST" }),
    );
  });
});
