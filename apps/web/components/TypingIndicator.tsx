/**
 * Indicador de espera da conversa (change reels-recording): bolha da
 * assistente com três pontinhos animados, exibida enquanto a resposta
 * ainda não começou a ser revelada — do envio da mensagem (por texto
 * ou por voz) até o primeiro trecho começar a tocar. Os pontos pulsam
 * em sequência; com `prefers-reduced-motion`, ficam estáticos.
 *
 * Acessibilidade: o indicador é `aria-hidden` porque a espera já é
 * anunciada pela linha de estado (`role="status"`, "Processando…") —
 * um segundo anúncio ao vivo duplicaria a informação para o leitor de
 * tela. Os pontos são puramente visuais.
 */
export default function TypingIndicator() {
  return (
    <div
      data-testid="typing-indicator"
      aria-hidden="true"
      className="self-start rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-3"
    >
      <span className="flex items-center gap-1.5">
        <span className="typing-dot" />
        <span className="typing-dot" />
        <span className="typing-dot" />
      </span>
    </div>
  );
}
