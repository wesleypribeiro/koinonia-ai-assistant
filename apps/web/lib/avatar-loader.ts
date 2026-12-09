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

/** Carrega o `.glb` da URL dada. Rejeita quando o arquivo falta ou falha. */
export function loadAvatarModel(url: string): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    new GLTFLoader().load(url, resolve, undefined, (error) => reject(error));
  });
}
