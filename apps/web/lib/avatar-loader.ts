/**
 * Carregamento do modelo do avatar da Lili (change avatar-lili).
 *
 * O `.glb` é gerado por Wesley numa ferramenta externa (Avaturn, plano
 * Basic gratuito) e colocado em `apps/web/public/avatar/lili.glb` — o
 * arquivo nunca entra no repo público (ver `.gitignore`). O caminho é
 * configurável por `NEXT_PUBLIC_AVATAR_MODEL_URL`.
 *
 * O carregamento é isolado aqui para que o componente possa ser testado
 * com o loader falso, sem WebGL em jsdom.
 */

import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/** Caminho padrão do modelo, servido de `apps/web/public/`. */
export const DEFAULT_AVATAR_MODEL_URL = "/avatar/lili.glb";

/** URL do modelo configurada, ou o padrão quando não configurada. */
export function getAvatarModelUrl(): string {
  const configured = process.env.NEXT_PUBLIC_AVATAR_MODEL_URL;
  if (configured !== undefined && configured.length > 0) {
    return configured;
  }
  return DEFAULT_AVATAR_MODEL_URL;
}

/**
 * Verdadeiro quando o motor é WebKit — o webview do app Tauri no Fedora
 * (WebKitGTK) ou o Safari. É o mesmo teste que o próprio three.js usa
 * para detectar o Safari no `GLTFLoader` (Safari no UA, sem Chrome nem
 * Android).
 */
export function isWebKitEngine(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  return /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
}

/**
 * Verdadeiro quando o `createImageBitmap` deve ser escondido durante o
 * carregamento do modelo (ver `loadAvatarModel`): no WebKit e no Android.
 * No webview do app Tauri no Android o UA traz Chrome e Android, então o
 * teste do WebKit não pega — e o sintoma é o mesmo: avatar cinza, sem
 * textura (verificado no Galaxy S24 em 2026-12-17). Esconder também no
 * Android inteiro (não só no webview) custa só a decodificação via `<img>`
 * uma vez por sessão, e o caminho comum funciona em todo lugar.
 */
export function shouldHideImageBitmap(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  return isWebKitEngine() || /android/i.test(navigator.userAgent);
}

/**
 * Carrega o `.glb` da URL dada. Rejeita quando o arquivo falta ou falha.
 *
 * No WebKit, o `GLTFLoader` decodifica as texturas com `createImageBitmap`
 * (`ImageBitmapLoader`), e esse caminho tem um bug histórico no WebKit:
 * as texturas chegam em branco no WebGL — o modelo renderiza cinza, sem
 * textura. O próprio three.js desvia desse caminho no Safari < 17, e há
 * um bug aberto no WebKit (bugs.webkit.org, nº 309561, mar/2026) com o
 * mesmo sintoma na pilha 2.50/Skia, que é a do WebKitGTK atual do Fedora.
 * No webview do Android o sintoma se repetiu (avatar cinza no Galaxy S24,
 * 2026-12-17), mesmo com Chrome no UA. Por isso, nesses motores o
 * `createImageBitmap` é escondido durante o carregamento, forçando o
 * `GLTFLoader` a usar o `TextureLoader` comum (elemento `<img>`), e
 * restaurado ao fim — com sucesso ou erro.
 */
export function loadAvatarModel(url: string): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    let restoreImageBitmap: (() => void) | undefined;
    if (
      shouldHideImageBitmap() &&
      typeof window !== "undefined" &&
      typeof window.createImageBitmap === "function"
    ) {
      const original = window.createImageBitmap;
      (
        window as unknown as { createImageBitmap?: unknown }
      ).createImageBitmap = undefined;
      restoreImageBitmap = () => {
        window.createImageBitmap = original;
      };
    }
    new GLTFLoader().load(
      url,
      (gltf) => {
        restoreImageBitmap?.();
        resolve(gltf);
      },
      undefined,
      (error) => {
        restoreImageBitmap?.();
        reject(error);
      },
    );
  });
}
