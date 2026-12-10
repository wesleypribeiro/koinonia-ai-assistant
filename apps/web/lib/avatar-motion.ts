/**
 * Movimento do avatar da Lili (change avatar-lili).
 *
 * Funções puras e testáveis: o nível de áudio (RMS 0–1, já medido por
 * `lib/audio-level.ts`) vira o peso do blendshape de boca (`jawOpen`),
 * e o movimento idle (respiração, piscar, cabeça) é procedural, sem
 * depender de clipe de animação exportado com o modelo. Com
 * `prefers-reduced-motion`, tudo fica estático: boca fechada, sem
 * respiração, piscar ou cabeça.
 *
 * O lip-sync do MVP é por amplitude: a boca abre e fecha com o volume,
 * sem formar os fonemas da fala (a evolução por visemas com Rhubarb é
 * trabalho futuro, fora do MVP).
 */

/** Ganho da boca: nível 1 → `jawOpen` no máximo. */
const JAW_GAIN = 1;

/** Suavização por quadro da boca (média móvel exponencial). */
const JAW_SMOOTHING = 0.35;

/** Período de um ciclo de respiração, em milissegundos. */
const BREATH_PERIOD_MS = 4000;

/**
 * Deslocamento vertical máximo da respiração, em unidades do modelo.
 *
 * O modelo é enquadrado com altura 1,7 e renderizado em ~240–320 px,
 * então 1 unidade vale ~140–190 px: 0,01 deslocava só 1–2 px (invisível
 * na verificação 4.1) e 0,03 desloca ~4–6 px — visível como respiração
 * em plano aberto, mas só ~1,8% da altura do corpo. No close-up, porém,
 * a janela visível tem só ~0,38 de altura: 0,03 é ~8% do quadro e o
 * movimento vertical vira flutuação (feedback do Wesley em 2026-12-10,
 * decisão 17). De volta a ±0,01: ~2,6% do quadro — perceptível como
 * "viva", sem balanço vertical evidente.
 */
const BREATH_AMPLITUDE = 0.01;

/** Intervalo entre piscadas, em milissegundos. */
const BLINK_CYCLE_MS = 3600;

/** Duração de uma piscada (fechar e abrir), em milissegundos. */
const BLINK_DURATION_MS = 140;

/**
 * Amplitude máxima da rotação da cabeça, em radianos.
 *
 * 0,05 rad (~3°) era imperceptível na verificação 4.1; 0,12 rad de yaw
 * (~7°) é um balanço suave e visível, dentro do movimento natural de
 * quem escuta — sem virar aceno. O pitch era 0,06 rad (~3,5°), mas no
 * close-up o balanço vertical da cabeça soma com a respiração e pesa
 * na sensação de flutuação (decisão 17): de volta a 0,03 rad (~1,7°),
 * o mesmo valor original — o yaw lateral continua em 0,12, porque o
 * movimento lateral não é o problema.
 */
const HEAD_YAW_AMPLITUDE = 0.12;
const HEAD_PITCH_AMPLITUDE = 0.03;

/**
 * Mapeia o nível de áudio (0 a 1) para o peso do blendshape `jawOpen`
 * (0 = boca fechada, 1 = boca aberta no máximo). Valores fora do
 * intervalo são limitados; nível inválido vira silêncio. Com movimento
 * reduzido, a boca fica sempre fechada.
 */
export function levelToJawOpen(level: number, reducedMotion: boolean): number {
  if (reducedMotion) {
    return 0;
  }
  if (!Number.isFinite(level)) {
    return 0;
  }
  return Math.min(1, Math.max(0, level)) * JAW_GAIN;
}

/**
 * Suaviza o peso da boca entre quadros (média móvel exponencial), para
 * a boca não tremer com a variação do nível a cada quadro.
 */
export function smoothJawOpen(previous: number, target: number): number {
  return previous + JAW_SMOOTHING * (target - previous);
}

/** Deslocamento vertical da respiração no instante dado, em unidades do modelo. */
export function breathOffset(timeMs: number): number {
  return BREATH_AMPLITUDE * Math.sin((2 * Math.PI * timeMs) / BREATH_PERIOD_MS);
}

/**
 * Peso do piscar no instante dado (0 = olhos abertos, 1 = olhos
 * fechados): uma piscada suave a cada `BLINK_CYCLE_MS`, com duração de
 * `BLINK_DURATION_MS`.
 */
export function blinkWeight(timeMs: number): number {
  const phase = ((timeMs % BLINK_CYCLE_MS) + BLINK_CYCLE_MS) % BLINK_CYCLE_MS;
  if (phase >= BLINK_DURATION_MS) {
    return 0;
  }
  return Math.sin((phase / BLINK_DURATION_MS) * Math.PI);
}

/** Rotação leve da cabeça no instante dado, em radianos. */
export function headRotation(timeMs: number): { yaw: number; pitch: number } {
  return {
    yaw: HEAD_YAW_AMPLITUDE * Math.sin(timeMs / 2600),
    pitch: HEAD_PITCH_AMPLITUDE * Math.sin(timeMs / 3400 + 1.2),
  };
}

export type IdleMotion = {
  /** Deslocamento vertical da respiração, em unidades do modelo. */
  breath: number;
  /** Peso do piscar (0 = olhos abertos, 1 = olhos fechados). */
  blink: number;
  /** Rotação horizontal da cabeça, em radianos. */
  yaw: number;
  /** Rotação vertical da cabeça, em radianos. */
  pitch: number;
};

/**
 * Movimento idle completo no instante dado. Com movimento reduzido,
 * tudo é zero: o avatar fica estático.
 */
export function computeIdleMotion(
  timeMs: number,
  reducedMotion: boolean,
): IdleMotion {
  if (reducedMotion) {
    return { breath: 0, blink: 0, yaw: 0, pitch: 0 };
  }
  const head = headRotation(timeMs);
  return {
    breath: breathOffset(timeMs),
    blink: blinkWeight(timeMs),
    yaw: head.yaw,
    pitch: head.pitch,
  };
}
