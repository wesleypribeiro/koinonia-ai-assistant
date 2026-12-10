#!/usr/bin/env bash
# Build do frontend web para o empacotamento Tauri (beforeBuildCommand).
#
# 1. Roda `next build` em apps/web com `TAURI_BUILD=1`, que liga a
#    exportação estática (`output: "export"` em `next.config.ts`) e
#    desliga `cacheComponents`/`partialPrefetching` (ainda não
#    suportados com exportação estática, segundo os docs do Next).
# 2. Exige o diretório estático `apps/web/out/index.html` — o Tauri
#    empacota arquivos estáticos, não o servidor Next.
set -euo pipefail
cd "$(dirname "$0")/.."

TAURI_BUILD=1 npm --prefix ../web run build

if [ ! -f ../web/out/index.html ]; then
  echo "ERRO: apps/web/out/index.html não existe." >&2
  echo "O Tauri empacota o app web como arquivos estáticos, e o build" >&2
  echo "do Next não gerou o diretório out/." >&2
  echo "Verifique em apps/web/next.config.ts o bloco TAURI_BUILD." >&2
  exit 1
fi

echo "Frontend OK: apps/web/out/index.html presente."
