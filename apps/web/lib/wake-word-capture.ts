/**
 * Captura de microfone para a escuta contínua (change versoes-fedora-android).
 *
 * `getUserMedia` a 16 kHz mono + `AudioContext` + `AudioWorklet`: o
 * processador de áudio posta os quadros do microfone (float32) para a
 * thread principal, sem bloquear a interface. Nada é gravado: os
 * quadros são processados pelo pipeline do openWakeWord e descartados.
 *
 * O processador vive num `Blob` criado em tempo de execução, para não
 * exigir um arquivo separado de worklet no `public/`. Se o navegador
 * não tiver `AudioWorklet`, `start()` rejeita e o motor fica
 * indisponível com o motivo explícito.
 */

export type AudioCaptureCallback = (
  samples: Float32Array,
  sampleRate: number,
) => void;

export type MicrophoneCapture = {
  /** Abre o microfone e passa a entregar quadros de áudio. */
  start(onAudio: AudioCaptureCallback): Promise<void>;
  /** Fecha o microfone e libera o `AudioContext`. */
  stop(): void;
};

const PROCESSOR_NAME = "wake-word-capture";

const PROCESSOR_SOURCE = `
class WakeWordCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel && channel.length > 0) {
      // Copia o quadro antes de postar: o buffer do worklet é reutilizado.
      this.port.postMessage(channel.slice(0));
    }
    return true;
  }
}
registerProcessor("${PROCESSOR_NAME}", WakeWordCaptureProcessor);
`;

export type MicrophoneCaptureDeps = {
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  createAudioContext?: (options: AudioContextOptions) => AudioContext;
};

export function createMicrophoneCapture(
  deps: MicrophoneCaptureDeps = {},
): MicrophoneCapture {
  const getUserMedia =
    deps.getUserMedia ??
    ((constraints: MediaStreamConstraints) =>
      navigator.mediaDevices.getUserMedia(constraints));
  const createAudioContext =
    deps.createAudioContext ??
    ((options: AudioContextOptions) => new AudioContext(options));

  let stream: MediaStream | null = null;
  let context: AudioContext | null = null;
  let node: AudioWorkletNode | null = null;
  let moduleUrl: string | null = null;
  let stopped = false;

  return {
    async start(onAudio) {
      stopped = false;
      stream = await getUserMedia({
        audio: { sampleRate: 16000, channelCount: 1 },
      });
      try {
        context = createAudioContext({ sampleRate: 16000 });
        if (
          typeof context.audioWorklet === "undefined" ||
          typeof context.createMediaStreamSource !== "function"
        ) {
          throw new Error("AudioWorklet não suportado neste navegador.");
        }
        moduleUrl = URL.createObjectURL(
          new Blob([PROCESSOR_SOURCE], { type: "text/javascript" }),
        );
        await context.audioWorklet.addModule(moduleUrl);
        const source = context.createMediaStreamSource(stream);
        node = new AudioWorkletNode(context, PROCESSOR_NAME);
        node.port.onmessage = (event: MessageEvent<Float32Array>) => {
          if (!stopped) {
            onAudio(event.data, context?.sampleRate ?? 16000);
          }
        };
        source.connect(node);
      } catch (err) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
        if (context !== null) {
          void context.close().catch(() => undefined);
          context = null;
        }
        if (moduleUrl !== null) {
          URL.revokeObjectURL(moduleUrl);
          moduleUrl = null;
        }
        throw err;
      }
    },

    stop() {
      stopped = true;
      try {
        node?.disconnect();
      } catch {
        // Nó já desconectado.
      }
      node = null;
      if (context !== null) {
        void context.close().catch(() => undefined);
        context = null;
      }
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      if (moduleUrl !== null) {
        URL.revokeObjectURL(moduleUrl);
        moduleUrl = null;
      }
    },
  };
}
