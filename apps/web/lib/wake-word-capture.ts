/**
 * Captura de microfone para a escuta contínua (change versoes-fedora-android).
 *
 * `getUserMedia` a 16 kHz mono + `AudioContext` + `AudioWorklet`: o
 * processador de áudio posta os quadros do microfone (float32) para a
 * thread principal, sem bloquear a interface. Nada é gravado: os
 * quadros são processados pelo pipeline do openWakeWord e descartados.
 *
 * O módulo vem da própria origem para respeitar a CSP do WebView.
 */

export type AudioCaptureCallback = (
  samples: Float32Array,
  sampleRate: number,
) => void;

export type MicrophoneCapture = {
  /** Abre o microfone e passa a entregar quadros de áudio. */
  start(onAudio: AudioCaptureCallback): Promise<void>;
  cloneStream?(): MediaStream | undefined;
  /** Fecha o microfone e libera o `AudioContext`. */
  stop(): void;
};

const PROCESSOR_NAME = "wake-word-capture";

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
  let stopped = false;

  return {
    cloneStream() {
      return stream?.active ? stream.clone() : undefined;
    },
    async start(onAudio) {
      stopped = false;
      stream = await getUserMedia({
        audio: { sampleRate: 16000, channelCount: 1 },
      });
      if (stopped) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
        return;
      }
      try {
        context = createAudioContext({ sampleRate: 16000 });
        if (
          typeof context.audioWorklet === "undefined" ||
          typeof context.createMediaStreamSource !== "function"
        ) {
          throw new Error("AudioWorklet não suportado neste navegador.");
        }
        await context.audioWorklet.addModule("/wake-word/capture.js");
        if (stopped) return;
        const source = context.createMediaStreamSource(stream);
        node = new AudioWorkletNode(context, PROCESSOR_NAME);
        node.port.onmessage = (event: MessageEvent<Float32Array>) => {
          if (!stopped) {
            onAudio(event.data, context?.sampleRate ?? 16000);
          }
        };
        source.connect(node);
      } catch (err) {
        this.stop();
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
    },
  };
}
