import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  ApiError,
  sendChatMessage,
  synthesizeSpeech,
  transcribeAudio,
} from "./api";

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    blob: async () => new Blob(["FAKE"], { type: "audio/mpeg" }),
  } as Response;
}

describe("api do backend de conversa", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("envia mensagem e histórico ao chat e devolve a resposta", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(jsonResponse({ reply: "Olá! Tudo bem?" }));
    const reply = await sendChatMessage(
      [{ role: "user", content: "Oi" }],
      "Tudo bem?",
    );
    expect(reply).toBe("Olá! Tudo bem?");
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

  it("devolve o blob de áudio da síntese", async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({}, 200));
    const blob = await synthesizeSpeech("Olá, tudo bem?");
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("audio/mpeg");
  });

  it("transforma erro da síntese em ApiError", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ detail: "Voz indisponível." }, 503),
    );
    await expect(synthesizeSpeech("Olá")).rejects.toThrow("Voz indisponível.");
  });
});
