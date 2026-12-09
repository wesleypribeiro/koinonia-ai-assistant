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

export type RvcHealth = {
  available: boolean;
  reason: string | null;
  provider: string | null;
  model: string | null;
  /** Motivo do fallback, só quando o principal caiu e o local assumiu. */
  fallbackReason: string | null;
};

export type HealthStatus = {
  status: string;
  service: string;
  environment: string;
  rvc: RvcHealth;
};

/** Áudio da síntese com os metadados da conversão RVC. */
export type SynthesisAudio = {
  audio: Blob;
  /** "converted" | "unavailable" | "disabled" (cabeçalho X-Koinonia-RVC). */
  rvcStatus: string;
  /** Quantidade de segmentos convertidos (cabeçalho X-Koinonia-RVC-Segments). */
  segments: number;
  /** Duração total medida da conversão RVC, em segundos, ou null sem conversão. */
  rvcSeconds: number | null;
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

/** Consulta o estado do serviço, incluindo o provedor RVC local. */
export async function fetchHealthStatus(): Promise<HealthStatus> {
  const response = await fetch(`${config.NEXT_PUBLIC_API_URL}/health`);
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorMessage(response));
  }
  const body = (await response.json()) as {
    status?: unknown;
    service?: unknown;
    environment?: unknown;
    rvc?: {
      available?: unknown;
      reason?: unknown;
      provider?: unknown;
      model?: unknown;
      fallback_reason?: unknown;
    };
  };
  if (
    typeof body.status !== "string" ||
    typeof body.service !== "string" ||
    typeof body.environment !== "string" ||
    typeof body.rvc?.available !== "boolean"
  ) {
    throw new ApiError(
      response.status,
      "Resposta de saúde do backend em formato inesperado.",
    );
  }
  return {
    status: body.status,
    service: body.service,
    environment: body.environment,
    rvc: {
      available: body.rvc.available,
      reason: typeof body.rvc.reason === "string" ? body.rvc.reason : null,
      provider:
        typeof body.rvc.provider === "string" ? body.rvc.provider : null,
      model: typeof body.rvc.model === "string" ? body.rvc.model : null,
      fallbackReason:
        typeof body.rvc.fallback_reason === "string"
          ? body.rvc.fallback_reason
          : null,
    },
  };
}

function readHeaderInt(headers: Headers, name: string): number {
  const value = headers.get(name);
  if (value === null) {
    return 1;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? 1 : parsed;
}

function readHeaderFloat(headers: Headers, name: string): number | null {
  const value = headers.get(name);
  if (value === null) {
    return null;
  }
  const parsed = Number.parseFloat(value);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Gera o áudio da resposta em português brasileiro (MP3, ou WAV
 * quando a voz RVC local está ativa), com os metadados da conversão
 * lidos dos cabeçalhos da resposta.
 */
export async function synthesizeSpeech(text: string): Promise<SynthesisAudio> {
  const response = await fetch(`${config.NEXT_PUBLIC_API_URL}/synthesize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorMessage(response));
  }
  return {
    audio: await response.blob(),
    rvcStatus: response.headers.get("x-koinonia-rvc") ?? "disabled",
    segments: readHeaderInt(response.headers, "x-koinonia-rvc-segments"),
    rvcSeconds: readHeaderFloat(response.headers, "x-koinonia-rvc-seconds"),
  };
}
