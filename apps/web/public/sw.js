/**
 * Service worker da PWA (change versoes-fedora-android, tarefa 2.1).
 *
 * Cache offline só da interface (app shell e arquivos estáticos):
 * as chamadas ao backend nunca são cacheadas — a conversa é sempre
 * ao vivo. A escuta por voz NÃO funciona com o app fechado: o service
 * worker não captura microfone e a página escondida é congelada pelo
 * navegador. Com o app aberto e visível, a escuta funciona normalmente
 * (ver README.md, seção "Ativação por voz").
 */

const CACHE_NAME = "lili-ai-v2";
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-512-maskable.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }
  const url = new URL(request.url);
  // Só o mesmo domínio é cacheado; o backend (outra origem ou porta)
  // e as chamadas de API passam direto pela rede.
  if (url.origin !== self.location.origin) {
    return;
  }
  if (request.mode === "navigate") {
    // Navegação: rede primeiro, com o app shell do cache como fallback.
    event.respondWith(fetch(request).catch(() => caches.match("/")));
    return;
  }
  // Modelos e runtime de wake word: rede primeiro. Esses arquivos
  // mudam (o `lili.onnx` é retreinado e copiado por cima do antigo) e
  // podem não existir ainda na primeira visita — com cache primeiro,
  // um 404 ou um modelo velho ficariam guardados para sempre e o
  // navegador nunca buscaria o arquivo novo (2026-12-11).
  if (
    url.pathname.startsWith("/wake-word/") ||
    url.pathname.startsWith("/ort/")
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request)),
    );
    return;
  }
  // Arquivos estáticos: cache primeiro, rede como fallback. Só
  // guarda a resposta quando ela é um sucesso — um 404 guardado
  // faria o navegador devolver o erro para sempre (2026-12-11).
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ??
        fetch(request).then((response) => {
          if (!response.ok) {
            return response;
          }
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        }),
    ),
  );
});
