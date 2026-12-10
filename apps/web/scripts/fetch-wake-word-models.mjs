/**
 * Baixa os dois extratores compartilhados do openWakeWord (v0.5.1) do
 * GitHub oficial e verifica tamanho e SHA-256 publicados.
 *
 * Os extratores são os mesmos para qualquer palavra; o modelo da
 * palavra (`lili.onnx`) NÃO é baixado aqui — ele é treinado (ver
 * `public/wake-word/README.md`, tarefa 0.2 da change).
 *
 * Uso: `node scripts/fetch-wake-word-models.mjs`
 */

import { createHash } from "node:crypto";
import { createWriteStream, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const VERSION = "v0.5.1";
const BASE_URL = `https://github.com/dscripka/openWakeWord/releases/download/${VERSION}`;

const MODELS = [
  {
    file: "melspectrogram.onnx",
    size: 1087958,
    sha256: "ba2b0e0f8b7b875369a2c89cb13360ff53bac436f2895cced9f479fa65eb176f",
  },
  {
    file: "embedding_model.onnx",
    size: 1326578,
    sha256: "70d164290c1d095d1d4ee149bc5e00543250a7316b59f31d056cff7bd3075c1f",
  },
];

const targetDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
  "wake-word",
);

async function download(model) {
  const target = join(targetDir, model.file);
  if (existsSync(target)) {
    const { size } = statSync(target);
    if (size === model.size) {
      console.log(`[wake-word] ${model.file} já existe (${size} bytes)`);
      return target;
    }
    console.log(
      `[wake-word] ${model.file} existe com tamanho diferente (${size} != ${model.size}) — baixando de novo`,
    );
  }
  const response = await fetch(`${BASE_URL}/${model.file}`);
  if (!response.ok) {
    throw new Error(
      `Download de ${model.file} falhou: HTTP ${response.status}`,
    );
  }
  await new Promise((resolve, reject) => {
    const stream = createWriteStream(target);
    response.body.pipe(stream);
    response.body.on("error", reject);
    stream.on("finish", resolve);
  });
  return target;
}

for (const model of MODELS) {
  const path = await download(model);
  const { readFileSync, statSync: stat } = await import("node:fs");
  const digest = createHash("sha256").update(readFileSync(path)).digest("hex");
  const { size } = stat(path);
  if (size !== model.size || digest !== model.sha256) {
    throw new Error(
      `${model.file} falhou na verificação (tamanho ${size}, sha256 ${digest})`,
    );
  }
  console.log(`[wake-word] ${model.file} OK (${size} bytes, sha256 conferido)`);
}

console.log(
  "[wake-word] Extratores prontos. Falta o modelo da palavra: public/wake-word/lili.onnx (ver README.md nessa pasta).",
);
