/**
 * Divisão da resposta em trechos para a reprodução segmentada.
 *
 * A resposta do LLM é dividida em frases e as frases curtas são
 * agrupadas até o limite de caracteres, para que cada trecho seja
 * sintetizado e reproduzido em sequência — o primeiro trecho começa
 * a tocar sem esperar a síntese da resposta inteira. A divisão
 * respeita fronteiras de frase e nunca corta uma frase no meio: uma
 * frase única maior que o limite é dividida na fronteira de palavra.
 */

const MAX_SEGMENT_CHARS = 200;

/** Divide uma frase longa na fronteira de palavra mais próxima. */
function splitLongSentence(sentence: string, maxChars: number): string[] {
  const words = sentence.split(/\s+/).filter((word) => word.length > 0);
  const parts: string[] = [];
  let current = "";
  for (const word of words) {
    const joined = current === "" ? word : `${current} ${word}`;
    if (joined.length <= maxChars) {
      current = joined;
    } else {
      if (current !== "") {
        parts.push(current);
      }
      current = word;
    }
  }
  if (current !== "") {
    parts.push(current);
  }
  return parts;
}

/** Divide o texto em trechos de até `maxChars` caracteres. */
export function splitReplyIntoSegments(
  text: string,
  maxChars: number = MAX_SEGMENT_CHARS,
): string[] {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return [];
  }
  // Divide após ., !, ? ou … seguidos de espaço, e em quebras de linha.
  const sentences = trimmed
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
  const segments: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (current !== "") {
        segments.push(current);
        current = "";
      }
      segments.push(...splitLongSentence(sentence, maxChars));
      continue;
    }
    const joined = current === "" ? sentence : `${current} ${sentence}`;
    if (joined.length <= maxChars) {
      current = joined;
    } else {
      segments.push(current);
      current = sentence;
    }
  }
  if (current !== "") {
    segments.push(current);
  }
  return segments;
}
