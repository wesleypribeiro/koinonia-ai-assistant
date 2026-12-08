import { config } from "./config";

/**
 * Cliente HTTP do frontend para os endpoints de conversa do backend.
 *
 * O frontend nunca vê chaves de API: todas as chamadas aos provedores
 * (OpenAI, Whisper, Edge TTS) acontecem no backend.
 */

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string" && body.detail.length > 0) {
      return body.detail;
    }
  } catch {
    // Resposta sem JSON: usa o texto de status.
  }
  return `Falha na requisição (HTTP ${response.status}).`;
}

/** Envia mensagem + histórico da sessão e devolve a resposta do LLM. */
export async function sendChatMessage(
  history: ChatMessage[],
  message: string,
): Promise<string> {
  const response = await fetch(`${config.NEXT_PUBLIC_API_URL}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, history }),
  });
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorMessage(response));
  }
  const body = (await response.json()) as { reply: string };
  return body.reply;
}

/** Envia o áudio gravado e devolve a transcrição em português brasileiro. */
export async function transcribeAudio(audio: Blob): Promise<string> {
  const form = new FormData();
  form.append("file", audio, "gravacao.webm");
  const response = await fetch(`${config.NEXT_PUBLIC_API_URL}/transcribe`, {
    method: "POST",
    body: form,
  });
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorMessage(response));
  }
  const body = (await response.json()) as { text: string };
  return body.text;
}

/** Gera o áudio da resposta em português brasileiro (MP3, ou WAV quando a voz RVC local está ativa). */
export async function synthesizeSpeech(text: string): Promise<Blob> {
  const response = await fetch(`${config.NEXT_PUBLIC_API_URL}/synthesize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorMessage(response));
  }
  return response.blob();
}
