/**
 * Utilidades de áudio para a detecção de palavra de ativação
 * (change versoes-fedora-android).
 *
 * Funções puras sobre amostras de áudio: nenhuma delas toca o
 * microfone nem o DOM, então os testes usam amostras como dados.
 * Este módulo não importa os outros módulos de wake word, para não
 * criar ciclo de importação com o motor.
 */

/**
 * Converte amostras de áudio float32 (-1 a 1, como entrega a Web Audio
 * API) para PCM de 16 bits (como espera o openWakeWord), com clamp.
 */
export function floatToInt16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return out;
}

/**
 * Reamostra por interpolação linear para 16 kHz. O `AudioContext` nem
 * sempre roda a 16 kHz mesmo quando pedido (o padrão do sistema pode
 * ser 48 kHz); sem reamostragem, o pipeline do openWakeWord receberia
 * o áudio na velocidade errada e a palavra nunca seria detectada.
 */
export function resampleToSampleRate(
  samples: Float32Array,
  fromRate: number,
  toRate: number,
): Float32Array {
  if (fromRate === toRate || samples.length === 0) {
    return samples;
  }
  const ratio = fromRate / toRate;
  const outLength = Math.floor(samples.length / ratio);
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i += 1) {
    const position = i * ratio;
    const index = Math.floor(position);
    const fraction = position - index;
    const a = samples[index] ?? 0;
    const b = samples[Math.min(index + 1, samples.length - 1)] ?? 0;
    out[i] = a + (b - a) * fraction;
  }
  return out;
}

/**
 * Acumulador de amostras: junta os quadros curtos que chegam do
 * microfone (tipicamente 128 amostras) até formar os trechos de 80 ms
 * (1280 amostras a 16 kHz) que o pipeline do openWakeWord consome.
 * O resto fica guardado para o próximo trecho; nada é descartado.
 */
export class SampleAccumulator {
  private pending: Float32Array = new Float32Array(0);

  /** Devolve os trechos completos formados pelas amostras recebidas. */
  push(samples: Float32Array, chunkSize: number): Float32Array[] {
    const merged = new Float32Array(this.pending.length + samples.length);
    merged.set(this.pending, 0);
    merged.set(samples, this.pending.length);
    const chunks: Float32Array[] = [];
    let offset = 0;
    while (merged.length - offset >= chunkSize) {
      chunks.push(merged.slice(offset, offset + chunkSize));
      offset += chunkSize;
    }
    this.pending = merged.slice(offset);
    return chunks;
  }

  /** Amostras guardadas aguardando o próximo trecho (0 a 1279). */
  get pendingCount(): number {
    return this.pending.length;
  }

  clear(): void {
    this.pending = new Float32Array(0);
  }
}
