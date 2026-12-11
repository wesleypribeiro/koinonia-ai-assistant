/**
 * Copia os arquivos `.wasm` do ONNX Runtime Web para `public/ort/`,
 * de onde o navegador os busca (`ort.env.wasm.wasmPaths = "/ort/"`,
 * em `lib/openwakeword-engine.ts`).
 *
 * Além dos `.wasm`, copia os `.mjs` de cola (`ort-wasm-*.mjs`):
 * no onnxruntime-web 1.31 o runtime carrega o backend via o `.mjs`
 * correspondente (ex.: `ort-wasm-simd-threaded.jsep.mjs`), que por
 * sua vez carrega o `.wasm`. Sem o `.mjs`, o navegador devolve 404
 * em `/ort/ort-wasm-simd-threaded.jsep.mjs` e o runtime não
 * inicializa — o que derruba o carregamento do extrator de mel
 * (2026-12-11, primeiro teste no navegador real).
 *
 * Roda automaticamente no `postinstall` (`npm ci` / `npm install`).
 * Os arquivos copiados são artefatos de build e não entram no Git
 * (ver `.gitignore`).
 */

import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "node_modules", "onnxruntime-web", "dist");
const target = join(root, "public", "ort");

mkdirSync(target, { recursive: true });

const copied = [];
for (const file of readdirSync(source)) {
  if (
    !file.startsWith("ort-wasm-") ||
    (!file.endsWith(".wasm") && !file.endsWith(".mjs"))
  ) {
    continue;
  }
  copyFileSync(join(source, file), join(target, file));
  copied.push(file);
}

if (copied.length === 0) {
  throw new Error(
    "Nenhum ort-wasm-*.wasm encontrado em node_modules/onnxruntime-web/dist — rode `npm install` novamente.",
  );
}

console.log(`[ort-wasm] ${copied.length} arquivos copiados para public/ort/:`);
for (const file of copied) {
  console.log(`[ort-wasm]   ${file}`);
}
