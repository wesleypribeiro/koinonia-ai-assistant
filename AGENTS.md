# Koinonia AI Assistant (Lili AI) — instruções para agentes de código

Assistente pessoal de IA da Koinonia Dev, com avatar 3D e voz
personalizada via RVC (Applio). Persona: **Lili AI**. Objetivo
inicial: gravar um Reels demonstrando desenvolvimento e IA. O dono do
projeto é Wesley; ele testa no Fedora e no Galaxy S24 e só aceita o
resultado quando vê funcionar no aparelho/navegador real.

## Regras de trabalho (não negociáveis)

- **Spec-Driven Development com OpenSpec**: proposta e specs em
  `openspec/changes/<nome>/` ANTES de qualquer código de
  implementação, e só implementar após aprovação explícita de Wesley
  para aquela change. Correções de defeitos em changes já aprovadas
  podem ser commitadas direto.
- **Especificações e documentação em português brasileiro.**
  Conversa com Wesley também em pt-BR, direta e prática.
- Testes automatizados e critérios objetivos de aceitação em toda
  change. Mocks para serviços externos. Sem overengineering.
  Arquitetura modular, SOLID, separação de responsabilidades.
- Não inventar resultados de benchmark; registrar medições reais com
  as condições em que foram feitas.
- Commits em pt-BR, formato `tipo: descrição (change)`.
- Não arquivar change nem promover specs antes da verificação em
  aparelho/navegador real por Wesley.

## Segurança e privacidade

- Somente modelos de voz autorizados. **Nunca versionar**: fotos da
  Lili, modelo 3D (`.glb`), gravações de voz, modelos RVC
  (`.pth`/`.index`), modelo da palavra de ativação e extratores
  (`.onnx`), credenciais ou `.env`. O `.gitignore` já cobre isso —
  não remover essas regras.
- Chaves de API só no backend (`apps/api/.env`), nunca no frontend
  nem em prints/commits.
- Provedor Colab é **experimental** (principal, com fallback local
  automático): sem contornar restrições/termos do serviço, sem
  automação de sessão, sem túnel automático. Sem Modal, RunPod ou
  outros serviços externos de GPU.
- Não modificar permanentemente a instalação do Applio; atualizar
  biblioteca no ambiente dele só com aval explícito de Wesley.
- Motor RVC persistente durante a sessão — nunca um processo Python
  novo por conversão.

## Estrutura e stack

- `apps/web` — Next.js, React, TypeScript, Tailwind, Motion.
  **Ler `apps/web/AGENTS.md`** antes de escrever código aqui (versão
  do Next.js com mudanças incompatíveis).
- `apps/api` — Python, FastAPI. Endpoints: `GET /health`,
  `POST /chat` (com tool calling da lista de tarefas),
  `POST /transcribe`, `POST /synthesize`, `GET /tasks`.
- `apps/desktop` — shell Tauri 2 (Fedora + Android), bandeja,
  sidecar do backend, serviço em primeiro plano no Android.
- `openspec/` — `project.md`, specs promovidas em `specs/`, changes
  abertas e arquivadas em `changes/`. Roadmap em
  `openspec/changes/archive/2026-12-07-project-foundation/ROADMAP.md`.
- Voz: Edge TTS pt-BR + RVC via Strategy Pattern
  (`rvc-local`/`rvc-colab`). STT: Whisper API pelo backend.
  LLM padrão `gpt-4o-mini`. Histórico só em memória no frontend;
  a lista de tarefas persiste em JSON local no backend.

## Como rodar (Fedora do Wesley)

Backend (com o Python do ambiente do Applio — o venv do projeto não
tem o Applio):

```bash
cd ~/koinonia-ai-assistant/apps/api
~/Documentos/Dione/apps/Applio/env/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Frontend: `npm run dev:web` na raiz (http://localhost:3000). Após
`git pull` com dependência nova, `npm install` em `apps/web`.

Testes: backend `cd apps/api && .venv/bin/python -m pytest tests/ -q`
(155 passando em 2026-12-17); frontend `cd apps/web && npx vitest run`
(249 passando) + `npx tsc --noEmit`. Rust: `cargo check`/clippy/fmt em
`apps/desktop/src-tauri` (`cargo test` exige libs GTK de sistema).

APK de teste (debug, assinado com chave de debug — release sem
assinatura não instala):

```bash
cd apps/desktop/src-tauri
cargo tauri android build --target aarch64 --apk --debug
```

App Fedora: `cargo tauri build --debug` e instalar com
`sudo dnf reinstall ./target/debug/bundle/rpm/*.rpm` (a versão do
pacote não muda; `dnf install` recusa).

## Estado atual (2026-12-19)

Changes abertas, todas implementadas e aguardando verificação de
Wesley — não arquivar sem o retorno dele:

- `avatar-lili` — avatar Avaturn T2 (blendshapes ARKit), close-up,
  sorriso máximo, boca por amplitude. Pausado por Wesley em
  2026-12-10 ("vamos deixar assim por hora"). Verificação 4.1 aberta.
- `reels-recording` — modo de gravação 9:16 com painel de falas.
  Verificação 2.1 em navegador real aberta.
- `versoes-fedora-android` — palavra "Lili" treinada (openWakeWord,
  recall 90% no limiar 0,5; aviso de disparo em silêncio 1/30),
  escuta funcionando na web. App Fedora: avatar e motor confirmados
  em 2026-12-15; microfone liberado na webview (`f55d658`) e backend
  que não sobe sozinho (sidecar roda a cópia empacotada sem `.env` e
  o backend exige `APP_ENV`; contorno: `api_dir` em
  `~/.config/dev.koinonia.lili-ai/lili-ai-desktop.json`) aguardando
  rebuild/teste e a escolha de Wesley. APK debug instalado no S24
  em 2026-12-17, avatar com textura confirmado.
- `lista-local-tarefas` — comandos de voz/texto sobre lista local
  (criar/listar/concluir/apagar, confirmação antes de apagar),
  painel somente leitura escondido num **menu hambúrguer** no
  cabeçalho (o avatar é o destaque; no modo Reels some tudo).
  Verificação 4.2 aberta.

### Bloqueio atual: app Android não alcança o backend

App configurado para `http://192.168.1.15:8000` (IP do Fedora na
Wi-Fi de casa; pode mudar via DHCP). Já descartado por evidência:
rede (o `/health` abre no Chrome do celular), firewall (porta 8000
já liberada), CORS (origem `http://tauri.localhost` liberada em
`e67e9b0` e provada por curl), CSP (`connect-src` libera http/https),
service worker (não intercepta outra origem), cleartext
(`usesCleartextTraffic=true` no Gradle/manifesto). Mesmo assim,
apertar Atualizar no app não gera linha nenhuma no log do uvicorn —
o pedido é barrado dentro do webview antes da rede.

Próximo passo combinado: inspecionar o console do app (APK debug) —
celular no USB com depuração ligada, `chrome://inspect/#devices` no
Chrome do Fedora, e coletar `location.origin` e o resultado de
`fetch('http://192.168.1.15:8000/health')` no console. Origem
`https://` indica conteúdo misto; origem http com erro indica
bloqueio do Android sobre o app na rede local.

### Decisões em aberto

- Gravar o Reels com a voz de exemplo (Eric Cartman, só teste) ou
  esperar o treino da voz da Lili (sessão de gravação de 10–15 min
  ainda sem dia; treino pelo Applio no Colab, depois `.pth`+`.index`
  para o Fedora e caminhos no `.env`).
- Wesley mencionou outra ideia de interface e pediu para deixar como
  está por enquanto — perguntar quando for oportuno.
- Release Android assinado (keystore local, `key.properties`, nunca
  versionar) só depois da validação no aparelho.
