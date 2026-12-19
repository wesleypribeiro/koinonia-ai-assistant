"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AudioOrb, { type OrbState } from "./AudioOrb";
import LiliAvatar from "./LiliAvatar";
import DemoScript from "./DemoScript";
import TypingIndicator from "./TypingIndicator";
import WakeWordListener from "./WakeWordListener";
import {
  createElementLevelSource,
  createMicrophoneLevelSource,
  type AudioLevelSource,
} from "@/lib/audio-level";
import {
  ApiError,
  sendChatMessage,
  synthesizeSpeech,
  transcribeAudio,
  type ChatMessage,
} from "@/lib/api";
import { config } from "@/lib/config";
import { splitReplyIntoSegments } from "@/lib/sentences";
import { createWakeWordEngine, type WakeWordEngine } from "@/lib/wake-word";

/**
 * Interface de conversa por texto e voz (change voice-conversation-core).
 *
 * Orquestração: voz → transcrição → LLM → síntese → reprodução.
 * O histórico vive apenas na memória da sessão (recarregar a página o
 * limpa). O texto da resposta é revelado por trecho, no momento em que
 * o áudio do trecho começa a tocar, para texto e voz chegarem juntos;
 * se a síntese ou a reprodução de um trecho falhar, o texto restante é
 * revelado mesmo assim, e a resposta escrita nunca se perde. Enquanto
 * a resposta ainda não começou a ser revelada, uma bolha com três
 * pontinhos animados mostra que a assistente está pensando — do envio
 * da mensagem (texto ou voz) até o primeiro trecho começar a tocar.
 * Uma falha em qualquer etapa exibe erro explícito e nunca apaga o
 * histórico: a mensagem do usuário permanece mesmo se o LLM falhar.
 *
 * Em modo de gravação (change reels-recording, prop `recording`), o
 * painel de demonstração aparece acima do compositor: clicar numa
 * sugestão envia a fala pela conversa normal.
 */

type Status = "idle" | "listening" | "processing" | "speaking";

type ChatConversationProps = {
  recording?: boolean;
  /**
   * Chamado quando uma resposta executou ação na lista local de
   * tarefas (change lista-local-tarefas): a página recarrega o
   * painel da lista.
   */
  onActionsExecuted?: () => void;
  /**
   * Motor de wake word (change versoes-fedora-android). Quando não
   * informado, cria o motor openWakeWord; `null` desativa a escuta.
   * Nos testes, passa-se o motor falso.
   */
  wakeWordEngine?: WakeWordEngine | null;
};

const STATUS_LABEL: Record<Exclude<Status, "idle">, string> = {
  listening: "Ouvindo…",
  processing: "Processando…",
  speaking: "Falando…",
};

export default function ChatConversation({
  recording = false,
  wakeWordEngine,
  onActionsExecuted,
}: ChatConversationProps) {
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
  // A resposta ainda não começou a ser revelada: os pontinhos de
  // espera ficam visíveis. Some no primeiro trecho revelado (ou no
  // erro, quando a resposta não vem).
  const [waitingForReply, setWaitingForReply] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const levelSourceRef = useRef<AudioLevelSource | null>(null);
  const historyRef = useRef<HTMLOListElement | null>(null);
  // Ativação por voz sem pedido: a gravação é descartada sem chamar o
  // backend (a escuta volta para `ouvindo`).
  const discardRecordingRef = useRef(false);
  const captureGeneration = useRef(0);

  /**
   * Motor de wake word (change versoes-fedora-android). Criar o motor
   * não toca o microfone nem a rede: os modelos só são carregados
   * quando o usuário liga a escuta. Com a escuta desligada, a conversa
   * funciona exatamente como antes.
   */
  const wakeWord = useMemo(
    () =>
      wakeWordEngine === undefined
        ? createWakeWordEngine({
            modelBaseUrl: config.NEXT_PUBLIC_WAKE_WORD_MODEL_URL,
          })
        : wakeWordEngine,
    [wakeWordEngine],
  );

  const busy = status !== "idle";

  /**
   * Avatar da Lili indisponível (modelo `.glb` ausente ou falha no
   * carregamento): o console volta para a esfera, sem erro na tela.
   * Em jsdom não há WebGL, então o avatar sempre cai aqui nos testes —
   * o caminho do avatar é exercitado em `LiliAvatar.test.tsx`.
   */
  const [avatarFailed, setAvatarFailed] = useState(false);
  const handleAvatarLoadError = useCallback(() => {
    setAvatarFailed(true);
  }, []);

  /** Estado do avatar/esfera: segue o estado da conversa. */
  const orbState: OrbState = status;

  /** Nível de áudio atual, lido da fonte ativa (microfone ou reprodução). */
  const getLevel = useCallback(
    () => levelSourceRef.current?.getLevel() ?? 0,
    [],
  );

  // Rolagem automática do histórico para a mensagem mais recente (e
  // para o indicador de espera, quando ele aparece).
  useEffect(() => {
    const list = historyRef.current;
    if (list !== null) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages, waitingForReply]);

  async function playAudioBlob(
    blob: Blob,
    onPlayStart?: () => void,
  ): Promise<void> {
    const url = URL.createObjectURL(blob);
    try {
      const audio = new Audio(url);
      // A esfera reage ao áudio real da reprodução.
      levelSourceRef.current = createElementLevelSource(audio);
      const ended = new Promise<void>((resolve, reject) => {
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error("Falha ao reproduzir o áudio."));
      });
      await audio.play();
      // A reprodução começou de fato: o chamador pode sincronizar a interface.
      onPlayStart?.();
      await ended;
    } finally {
      levelSourceRef.current?.close();
      levelSourceRef.current = null;
      URL.revokeObjectURL(url);
    }
  }

  /**
   * Sintetiza e reproduz a resposta por trechos, revelando o texto de
   * cada trecho no histórico no momento em que o áudio dele começa a
   * tocar. Se a síntese ou a reprodução de um trecho falhar, o texto
   * restante é revelado mesmo assim: a conversa nunca fica sem a
   * resposta escrita por falha de áudio.
   */
  async function playReplyAudio(
    reply: string,
    history: ChatMessage[],
    userMessage: ChatMessage,
  ): Promise<void> {
    const segments = splitReplyIntoSegments(reply);
    if (segments.length === 0) {
      setWaitingForReply(false);
      setMessages([
        ...history,
        userMessage,
        { role: "assistant", content: reply },
      ]);
      return;
    }
    setStatus("speaking");
    let revealedSegments = 0;
    const revealSegment = (segment: string) => {
      // O primeiro trecho começou a tocar: a espera acabou.
      setWaitingForReply(false);
      setMessages((previous) => {
        const last = previous[previous.length - 1];
        if (last !== undefined && last.role === "assistant") {
          const content =
            last.content === "" ? segment : `${last.content} ${segment}`;
          return [...previous.slice(0, -1), { role: "assistant", content }];
        }
        return [...previous, { role: "assistant", content: segment }];
      });
    };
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
        await playAudioBlob(result.audio, () => {
          revealSegment(segments[index]);
          revealedSegments = index + 1;
        });
      }
    } catch {
      for (const segment of segments.slice(revealedSegments)) {
        revealSegment(segment);
      }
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
    setWaitingForReply(true);
    try {
      const { reply, actions } = await sendChatMessage(history, trimmed);
      if (actions.length > 0) {
        // A lista mudou: o painel recarrega já, enquanto ela fala.
        onActionsExecuted?.();
      }
      // A resposta NÃO aparece inteira de uma vez: cada trecho é
      // revelado no histórico quando o áudio dele começa a tocar.
      await playReplyAudio(reply, history, userMessage);
    } catch (err) {
      const detail =
        err instanceof ApiError
          ? err.message
          : "Não foi possível conversar com a assistente. Tente novamente.";
      setError(detail);
      setWaitingForReply(false);
      setStatus("idle");
    }
  }

  async function startRecording(activated = false): Promise<void> {
    if (busy || typeof MediaRecorder === "undefined") {
      setError("A gravação de áudio não é suportada neste navegador.");
      return;
    }
    setError(null);
    setVoiceWarning(null);
    setRvcNotice(null);
    setLatency(null);
    try {
      const generation = ++captureGeneration.current;
      const stream =
        activated && wakeWord?.cloneStream
          ? wakeWord.cloneStream()
          : await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!stream) throw new Error("Escuta interrompida.");
      if (generation !== captureGeneration.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      chunksRef.current = [];
      // A esfera reage ao áudio real do microfone.
      levelSourceRef.current = createMicrophoneLevelSource(stream);
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };
      recorder.onstop = () => {
        recorderRef.current = null;
        streamRef.current = null;
        const audio = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        chunksRef.current = [];
        stream.getTracks().forEach((track) => track.stop());
        levelSourceRef.current?.close();
        levelSourceRef.current = null;
        if (discardRecordingRef.current) {
          // Ativação por voz sem pedido (silêncio após "Lili"): o áudio
          // anterior à ativação nunca é enviado — e este trecho, sem
          // pedido, também não vai para o backend.
          discardRecordingRef.current = false;
          setStatus("idle");
          return;
        }
        void (async () => {
          setStatus("processing");
          setWaitingForReply(true);
          try {
            const text = await transcribeAudio(audio);
            await sendMessage(text);
          } catch (err) {
            const detail =
              err instanceof ApiError
                ? err.message
                : "Não foi possível transcrever o áudio. Tente novamente.";
            setError(detail);
            setWaitingForReply(false);
            setStatus("idle");
          }
        })();
      };
      recorderRef.current = recorder;
      recorder.start();
      setStatus("listening");
    } catch {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      levelSourceRef.current?.close();
      levelSourceRef.current = null;
      recorderRef.current = null;
      setError("Não foi possível acessar o microfone. Verifique a permissão.");
    }
  }

  function stopRecording(): void {
    if (recorderRef.current?.state !== "inactive") recorderRef.current?.stop();
  }

  /**
   * Cancela a gravação em andamento sem enviar o áudio (ativação por
   * voz sem pedido). A gravação por botão continua usando
   * `stopRecording`, que envia normalmente.
   */
  const cancelRecording = useCallback(() => {
    captureGeneration.current++;
    if (
      recorderRef.current !== null &&
      recorderRef.current.state !== "inactive"
    ) {
      discardRecordingRef.current = true;
      recorderRef.current.stop();
    }
  }, []);

  return (
    <section
      id="conversa"
      aria-label="Conversa com a assistente"
      className={`flex min-h-0 w-full max-w-2xl flex-1 flex-col items-center ${recording ? "gap-2 overflow-y-auto" : "gap-4 overflow-hidden"}`}
    >
      {avatarFailed ? (
        <AudioOrb state={orbState} getLevel={getLevel} />
      ) : (
        <LiliAvatar
          state={orbState}
          getLevel={getLevel}
          onLoadError={handleAvatarLoadError}
        />
      )}

      {status !== "idle" && (
        <p
          role="status"
          aria-label="Estado da conversa"
          className="text-sm text-cyan-200/80"
        >
          {status === "speaking" && speechPart !== null
            ? `Falando (parte ${speechPart.current} de ${speechPart.total})…`
            : STATUS_LABEL[status]}
        </p>
      )}
      {latency !== null && status === "speaking" && (
        <p className="text-sm tabular-nums text-slate-400">{latency}</p>
      )}

      {/*
        Escuta por palavra de ativação (change versoes-fedora-android):
        desligada por padrão; ligada, detectar "Lili" inicia a mesma
        gravação por voz do botão "Gravar áudio".
      */}
      <WakeWordListener
        engine={wakeWord}
        conversationStatus={status}
        onWakeWord={() => void startRecording(true)}
        onActivationTimeout={cancelRecording}
        onSpeechEnd={stopRecording}
        getAudioLevel={getLevel}
      />

      {/*
        Sem aria-live no histórico: anunciar cada trecho revelado faria o
        leitor de tela falar fragmentos no meio da reprodução. O progresso
        da fala é anunciado pela linha de estado (role="status") e o texto
        completo fica no DOM para leitura no ritmo do usuário.
      */}
      <ol
        ref={historyRef}
        aria-label="Histórico da sessão"
        className={`flex w-full flex-1 flex-col gap-3 overflow-y-auto pr-1 ${recording ? "min-h-14" : "min-h-0"}`}
      >
        {messages.map((message, index) => (
          <li
            key={`${message.role}-${index}`}
            className={
              message.role === "user"
                ? "self-end rounded-lg bg-cyan-400 px-4 py-2 text-slate-950"
                : "self-start rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-2 text-slate-100"
            }
          >
            {message.content}
          </li>
        ))}
        {messages.length === 0 && (
          <li className="text-center text-slate-400">
            Diga olá por texto ou voz para começar a conversa.
          </li>
        )}
        {waitingForReply && (
          <li>
            <TypingIndicator />
          </li>
        )}
      </ol>

      {error !== null && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      {voiceWarning !== null && (
        <p role="alert" className="text-sm text-amber-400">
          {voiceWarning}
        </p>
      )}
      {rvcNotice !== null && (
        <p className="text-sm text-amber-400">{rvcNotice}</p>
      )}

      {recording && (
        <DemoScript
          disabled={busy}
          onSelect={(text) => void sendMessage(text)}
        />
      )}

      <form
        className="flex w-full shrink-0 gap-2"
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
          autoComplete="off"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-cyan-400/30 bg-slate-900 px-4 py-2 text-slate-100 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
        />
        <button
          type="submit"
          disabled={busy || input.trim().length === 0}
          className="min-h-11 cursor-pointer touch-manipulation rounded-lg bg-cyan-400 px-4 py-2 font-medium text-slate-950 transition-colors hover:bg-cyan-300 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
        >
          Enviar
        </button>
        {status === "listening" ? (
          <button
            type="button"
            onClick={stopRecording}
            className="min-h-11 cursor-pointer touch-manipulation rounded-lg bg-red-600 px-4 py-2 font-medium text-white transition-colors hover:bg-red-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-300"
          >
            Parar gravação
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void startRecording()}
            disabled={busy}
            className="min-h-11 cursor-pointer touch-manipulation rounded-lg border border-cyan-400/30 px-4 py-2 text-cyan-100 transition-colors hover:bg-cyan-400/10 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            Gravar áudio
          </button>
        )}
      </form>
    </section>
  );
}
