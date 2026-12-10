/**
 * Registro do service worker da PWA (change versoes-fedora-android).
 *
 * Componente cliente sem interface: registra o `/sw.js` ao montar e
 * registra o resultado no console. Sem suporte a service worker, não
 * faz nada — o app continua funcionando como site normal.
 */

"use client";

import { useEffect } from "react";

export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      process.env.NODE_ENV === "test"
    ) {
      return;
    }
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => {
        console.info("[PWA] service worker registrado");
      })
      .catch(() => {
        console.info("[PWA] service worker não registrado");
      });
  }, []);

  return null;
}
