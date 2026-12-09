/**
 * Helper da Fullscreen API (change reels-recording).
 *
 * Chamadas guardadas para não quebrar onde a API não existe; a falha
 * (ex.: sem gesto do usuário) é silenciada e o chamador continua sem
 * tela cheia. Usado pelo botão de tela cheia e pelo modo de gravação.
 */

export async function enterFullscreen(): Promise<void> {
  try {
    if (typeof document.documentElement.requestFullscreen === "function") {
      await document.documentElement.requestFullscreen();
    }
  } catch {
    // A falha não quebra a página; o chamador continua sem tela cheia.
  }
}

export async function exitFullscreen(): Promise<void> {
  try {
    if (typeof document.exitFullscreen === "function") {
      await document.exitFullscreen();
    }
  } catch {
    // Idem.
  }
}
