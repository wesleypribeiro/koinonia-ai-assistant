/**
 * Copia os arquivos `.wasm` do ONNX Runtime Web para `public/ort/`,
 * de onde o navegador os busca (`ort.env.wasm.wasmPaths = "/ort/"`,
 * em `lib/openwakeword-engine.ts`).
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
  if (!file.startsWith("ort-wasm-") || !file.endsWith(".wasm")) {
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
