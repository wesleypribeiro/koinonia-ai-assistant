"use client";

import { useRef, useState } from "react";
import {
  ApiError,
  sendChatMessage,
  synthesizeSpeech,
  transcribeAudio,
  type ChatMessage,
} from "@/lib/api";
import { splitReplyIntoSegments } from "@/lib/sentences";

/**
 * Interface de conversa por texto e voz (change voice-conversation-core).
 *
 * Orquestração: voz → transcrição → LLM → síntese → reprodução.
 * O histórico vive apenas na memória da sessão (recarregar a página o
 * limpa). Uma falha em qualquer etapa exibe erro explícito e nunca
 * apaga o histórico: a resposta em texto continua visível mesmo se a
 * voz falhar, e a mensagem do usuário permanece mesmo se o LLM falhar.
 */

type Status = "idle" | "listening" | "processing" | "speaking";

const STATUS_LABEL: Record<Exclude<Status, "idle">, string> = {
  listening: "Ouvindo…",
  processing: "Processando…",
  speaking: "Falando…",
};

export default function ChatConversation() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [voiceWarning, setVoiceWarning] = useState<string | null>(null);
  const [rvcNotice, setRvcNotice] = useState<string | null>(null);
  const [latency, setLatency] = useState<string | null>(null);
  const [speechPart, setSpeechPart] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const busy = status !== "idle";

  async function playAudioBlob(blob: Blob): Promise<void> {
    const url = URL.createObjectURL(blob);
    try {
      const audio = new Audio(url);
      const ended = new Promise<void>((resolve) => {
        audio.onended = () => resolve();
      });
      await audio.play();
      await ended;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function playReplyAudio(reply: string): Promise<void> {
    const segments = splitReplyIntoSegments(reply);
    setStatus("speaking");
    try {
      for (let index = 0; index < segments.length; index += 1) {
        setSpeechPart({ current: index + 1, total: segments.length });
        const started = performance.now();
        const result = await synthesizeSpeech(segments[index]);
        const synthesisSeconds = (performance.now() - started) / 1000;
        setLatency(
          `Parte ${index + 1} de ${segments.length} · síntese ` +
            `${synthesisSeconds.toFixed(1)} s` +
            (result.rvcSeconds !== null
              ? ` · RVC ${result.rvcSeconds.toFixed(1)} s ` +
                `(${result.segments} ${result.segments === 1 ? "segmento" : "segmentos"})`
              : ""),
        );
        if (
          result.rvcStatus === "unavailable" ||
          result.rvcStatus === "disabled"
        ) {
          setRvcNotice(
            "Voz personalizada indisponível no momento — usando a voz padrão.",
          );
        }
        await playAudioBlob(result.audio);
      }
    } catch {
      setVoiceWarning(
        "Voz indisponível no momento: a resposta está apenas em texto.",
      );
    } finally {
      setSpeechPart(null);
      setStatus("idle");
    }
  }

  async function sendMessage(text: string): Promise<void> {
    const trimmed = text.trim();
    if (trimmed.length === 0 || busy) {
      return;
    }
    const userMessage: ChatMessage = { role: "user", content: trimmed };
    const history = messages;
    setMessages([...history, userMessage]);
    setInput("");
    setError(null);
    setVoiceWarning(null);
    setRvcNotice(null);
    setLatency(null);
    setStatus("processing");
    try {
      const reply = await sendChatMessage(history, trimmed);
      const assistantMessage: ChatMessage = {
        role: "assistant",
        content: reply,
      };
      setMessages([...history, userMessage, assistantMessage]);
      await playReplyAudio(reply);
    } catch (err) {
      const detail =
        err instanceof ApiError
          ? err.message
          : "Não foi possível conversar com a assistente. Tente novamente.";
      setError(detail);
      setStatus("idle");
    }
  }

  async function startRecording(): Promise<void> {
    if (busy || typeof MediaRecorder === "undefined") {
      setError("A gravação de áudio não é suportada neste navegador.");
      return;
    }
    setError(null);
    setVoiceWarning(null);
    setRvcNotice(null);
    setLatency(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };
      recorder.onstop = () => {
        const audio = new Blob(chunksRef.current, { type: "audio/webm" });
        stream.getTracks().forEach((track) => track.stop());
        void (async () => {
          setStatus("processing");
          try {
            const text = await transcribeAudio(audio);
            await sendMessage(text);
          } catch (err) {
            const detail =
              err instanceof ApiError
                ? err.message
                : "Não foi possível transcrever o áudio. Tente novamente.";
            setError(detail);
            setStatus("idle");
          }
        })();
      };
      recorderRef.current = recorder;
      recorder.start();
      setStatus("listening");
    } catch {
      setError("Não foi possível acessar o microfone. Verifique a permissão.");
    }
  }

  function stopRecording(): void {
    recorderRef.current?.stop();
  }

  return (
    <section aria-label="Conversa com a assistente">
      {status !== "idle" && (
        <p role="status" className="text-sm text-zinc-500 dark:text-zinc-400">
          {status === "speaking" && speechPart !== null
            ? `Falando (parte ${speechPart.current} de ${speechPart.total})…`
            : STATUS_LABEL[status]}
        </p>
      )}
      {latency !== null && status === "speaking" && (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{latency}</p>
      )}

      <ol className="flex w-full max-w-2xl flex-col gap-3">
        {messages.map((message, index) => (
          <li
            key={`${message.role}-${index}`}
            className={
              message.role === "user"
                ? "self-end rounded-lg bg-zinc-900 px-4 py-2 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900"
                : "self-start rounded-lg bg-zinc-200 px-4 py-2 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
            }
          >
            {message.content}
          </li>
        ))}
        {messages.length === 0 && (
          <li className="text-center text-zinc-500 dark:text-zinc-400">
            Diga olá por texto ou voz para começar a conversa.
          </li>
        )}
      </ol>

      {error !== null && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {voiceWarning !== null && (
        <p role="alert" className="text-sm text-amber-600 dark:text-amber-400">
          {voiceWarning}
        </p>
      )}
      {rvcNotice !== null && (
        <p className="text-sm text-amber-600 dark:text-amber-400">
          {rvcNotice}
        </p>
      )}

      <form
        className="flex w-full max-w-2xl gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void sendMessage(input);
        }}
      >
        <label htmlFor="chat-input" className="sr-only">
          Mensagem
        </label>
        <input
          id="chat-input"
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Digite sua mensagem…"
          disabled={busy}
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        />
        <button
          type="submit"
          disabled={busy || input.trim().length === 0}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-zinc-50 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          Enviar
        </button>
        {status === "listening" ? (
          <button
            type="button"
            onClick={stopRecording}
            className="rounded-lg bg-red-600 px-4 py-2 text-white"
          >
            Parar gravação
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void startRecording()}
            disabled={busy}
            className="rounded-lg border border-zinc-300 px-4 py-2 disabled:opacity-50 dark:border-zinc-700"
          >
            Gravar áudio
          </button>
        )}
      </form>
    </section>
  );
}
