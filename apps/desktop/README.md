# Lili AI — versão desktop (Tauri 2.x)

Shell Tauri do app web (`apps/web`) para o Fedora (`.rpm` e
`.AppImage`) e o Android (`apk`/`aab`). Change
`versoes-fedora-android`.

## O que o shell faz

- **Fedora:** janela do app web, bandeja do sistema (abrir,
  ligar/desligar a escuta, sair), fechar a janela minimiza para a
  bandeja (configurável), backend acompanhante (`sidecar`): sobe o
  uvicorn com o Python do ambiente do Applio ao abrir o app e
  desliga junto ao fechar. Se o acompanhante falhar, o app avisa e
  continua com o backend manual.
- **Android:** o mesmo app web, serviço em primeiro plano do tipo
  microfone com notificação persistente ("Ouvindo por 'Lili...'"),
  para a escuta continuar com o app em segundo plano e a tela
  bloqueada. O endereço do backend é o configurado no app (campo
  do agente web); o shell não fixa nenhum endereço.
- **Escuta em segundo plano no Fedora:** webview com a janela
  oculta — a página continua rodando na bandeja. Não há captura
  nativa em Rust nesta v1.

## Comandos expostos ao app web

- `get_desktop_config` / `set_desktop_config` — configuração
  persistida (`close_to_tray`, `applio_python`, `api_dir`,
  `backend_host`, `backend_port`).
- `get_listening` / `set_listening` — liga/desliga a escuta (o
  shell emite `lili://listening-changed` ao app web; no Android,
  liga/desliga o serviço em primeiro plano).
- `get_sidecar_status` — último status do acompanhante; o app
  também emite `lili://sidecar-status` (`starting` | `ready` |
  `failed` com o motivo).
- No Android, via plugin `lili-listening`:
  `start_listening_service`, `stop_listening_service`,
  `is_listening_service_running`,
  `is_ignoring_battery_optimizations`,
  `open_battery_optimization_settings`.

## Configuração por variáveis de ambiente

- `LILI_APPLIO_PYTHON` — Python do ambiente do Applio (padrão:
  `/home/wesleypribeiro/Documentos/Dione/apps/Applio/env/bin/python`).
- `LILI_API_DIR` — diretório de `apps/api` do sidecar.

## Desenvolvimento

```sh
cargo tauri dev        # sobe o Next em localhost:3000 e o shell
cargo test             # testes Rust (sem microfone, sem aparelho)
cargo tauri build      # .rpm e .AppImage (exige apps/web/out — ver abaixo)
cargo tauri android init   # scaffold Android (exige JDK 17 + SDK)
cargo tauri android build -- --debug --target aarch64 --apk
```

## Pendência conhecida (não inventada)

O `cargo tauri build` exige `apps/web/out/index.html` (o Tauri
empacota arquivos estáticos). Esse diretório só existe se
`apps/web/next.config.ts` tiver `output: "export"` — mudança do
agente web, fora deste diretório. Sem ela, o build falha com a
mensagem exata do que falta (`scripts/build-frontend.sh`).
