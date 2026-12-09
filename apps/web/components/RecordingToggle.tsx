"use client";

type RecordingToggleProps = {
  recording: boolean;
  onToggle: () => void;
};

/**
 * Botão do modo de gravação (change reels-recording).
 *
 * Altera o estado do modo de gravação na página; a entrada e a saída
 * da tela cheia são efeito colateral do botão na página, não deste
 * componente. O rótulo visível diz o que o botão faz; o `aria-pressed`
 * informa o estado.
 */

export default function RecordingToggle({
  recording,
  onToggle,
}: RecordingToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={recording}
      className="flex min-h-11 cursor-pointer touch-manipulation items-center gap-2 rounded-lg border border-red-400/40 px-3 py-2 text-sm text-red-100 transition-colors hover:border-red-400/60 hover:bg-red-400/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-300"
    >
      {recording ? "Parar gravação" : "Gravar Reels"}
    </button>
  );
}
