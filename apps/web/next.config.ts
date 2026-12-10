import type { NextConfig } from "next";

// Build para o Tauri (`TAURI_BUILD=1`, via
// `apps/desktop/scripts/build-frontend.sh`): exportação estática em
// `apps/web/out/` — o Tauri empacota arquivos estáticos, não o
// servidor Next. `cacheComponents` e `partialPrefetching` ainda não
// são suportados com `output: "export"` (docs do Next,
// static-exports), então são desligados só nesse build. O build web
// normal (`npm run build`, `npm run dev`) não muda: sem `TAURI_BUILD`
// a configuração continua como antes. O app é 100% cliente (sem
// `next/image` nem APIs dinâmicas de servidor), então a exportação
// estática não muda o comportamento no navegador (change
// versoes-fedora-android, 3.1/4.1).
const isTauriBuild = process.env.TAURI_BUILD === "1";

const nextConfig: NextConfig = {
  /* config options here */
  output: isTauriBuild ? "export" : undefined,
  cacheComponents: !isTauriBuild,
  partialPrefetching: !isTauriBuild,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
