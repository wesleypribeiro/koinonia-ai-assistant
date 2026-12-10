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

const CACHE_NAME = "lili-ai-v1";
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
  // Arquivos estáticos: cache primeiro, rede como fallback.
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ??
        fetch(request).then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        }),
    ),
  );
});
