# Arquitetura — Koinonia AI Assistant

Documento atualizado na change `voice-conversation-core` (fundação: `project-foundation`, arquivada). Decisões e racional completo em `openspec/changes/voice-conversation-core/design.md`.

## Visão geral

Monorepo com duas aplicações independentes que se comunicam por HTTP:

- **Frontend** (`apps/web`): Next.js 16 com App Router, React 19, TypeScript estrito e Tailwind CSS 4. Não contém segredos.
- **Backend** (`apps/api`): Python 3.12 com FastAPI. É o único lugar onde chaves de API podem existir (por variável de ambiente).

Não há WebSocket nesta fundação. O streaming de áudio será decidido na change de conversa por voz.

## Árvore do repositório

```
koinonia-ai-assistant/
├── .gitignore
├── package.json              # Scripts de conveniência na raiz (delegam para apps/*)
├── README.md
├── ARCHITECTURE.md
├── apps/
│   ├── web/
│   │   ├── .env.example      # NEXT_PUBLIC_API_URL (pública; não é segredo)
│   │   ├── .prettierrc.json
│   │   ├── AGENTS.md         # Regras do Next.js geradas pelo create-next-app
│   │   ├── app/
│   │   │   ├── favicon.ico
│   │   │   ├── globals.css   # Tailwind CSS + animações da esfera JARVIS
│   │   │   ├── layout.tsx    # Layout raiz (pt-BR, metadados do projeto)
│   │   │   ├── page.tsx      # Página inicial — console JARVIS
│   │   │   └── page.test.tsx
│   │   ├── components/
│   │   │   ├── AudioOrb.tsx            # Esfera animada (reage ao áudio real)
│   │   │   ├── AudioOrb.test.tsx
│   │   │   ├── ChatConversation.tsx    # Conversa texto/voz, estados e erros
│   │   │   ├── ChatConversation.test.tsx
│   │   │   ├── DemoScript.tsx          # Painel de demonstração (modo de gravação)
│   │   │   ├── DemoScript.test.tsx
│   │   │   ├── FullscreenToggle.tsx    # Botão de modo tela cheia
│   │   │   ├── FullscreenToggle.test.tsx
│   │   │   ├── ProviderStatus.tsx      # Faixa de status do provedor de voz
│   │   │   ├── ProviderStatus.test.tsx
│   │   │   ├── RecordingToggle.tsx     # Botão do modo de gravação
│   │   │   └── RecordingToggle.test.tsx
│   │   ├── eslint.config.mjs
│   │   ├── lib/
│   │   │   ├── api.ts        # Cliente HTTP: /chat, /transcribe, /synthesize, /health
│   │   │   ├── api.test.ts
│   │   │   ├── audio-level.ts      # Nível de áudio em tempo real (Web Audio)
│   │   │   ├── audio-level.test.ts
│   │   │   ├── config.ts     # Config pública validada com Zod
│   │   │   ├── config.test.ts
│   │   │   ├── demo-script.ts      # Falas fixas de demonstração (Reels)
│   │   │   ├── demo-script.test.ts
│   │   │   ├── fullscreen.ts       # Helper da Fullscreen API
│   │   │   ├── fullscreen.test.ts
│   │   │   ├── sentences.ts  # Divisão da resposta em trechos por frase
│   │   │   └── sentences.test.ts
│   │   ├── next-env.d.ts   # Gerado pelo Next.js
│   │   ├── next.config.ts
│   │   ├── package.json
│   │   ├── package-lock.json # Lockfile do frontend
│   │   ├── public/           # Arquivos estáticos do scaffold
│   │   ├── tsconfig.json     # strict: true
│   │   ├── vitest.config.mts
│   │   └── vitest.setup.ts
│   └── api/
│       ├── .env.example      # APP_ENV (obrigatória), API_HOST, API_PORT, LOG_LEVEL
│       ├── app/
│       │   ├── __init__.py
│       │   ├── main.py       # FastAPI app; importa config (valida o ambiente)
│       │   ├── config.py     # Settings a partir do ambiente; falha sem APP_ENV
│       │   ├── models/       # Modelos de domínio futuros (ver abaixo)
│       │   ├── routers/
│       │   │   ├── health.py     # GET /health
│       │   │   ├── chat.py       # POST /chat
│       │   │   ├── transcribe.py # POST /transcribe
│       │   │   └── synthesize.py # POST /synthesize
│       │   ├── schemas/
│       │   │   ├── health.py        # HealthResponse (Pydantic)
│       │   │   ├── chat.py          # ChatRequest/ChatResponse/ChatMessage
│       │   │   ├── transcription.py # TranscriptionResponse
│       │   │   └── synthesis.py     # SynthesisRequest
│       │   └── services/
│       │       ├── health.py        # Lógica do estado de saúde (inclui RVC)
│       │       ├── llm.py           # LLM (OpenAI API); ProviderError em falha
│       │       ├── transcription.py # STT (Whisper API) + validação de áudio
│       │       ├── speech.py        # TTS (Edge TTS) → pipeline de áudio
│       │       ├── audio_pipeline.py# Ponto de extensão do áudio (RVC)
│       │       ├── audio_format.py  # Decodificação MP3 → WAV (ffmpeg) + validação WAV
│       │       ├── rvc_params.py    # Parâmetros de conversão RVC + validação
│       │       ├── rvc_engine.py    # Motor persistente + adaptador Applio
│       │       ├── voice_provider.py# Interface de provedor + LocalRVCProvider + ColabRVCProvider
│       │       └── errors.py        # ProviderError (traduzido em HTTP 503)
│       ├── pyproject.toml    # Dependências com versões fixadas + config do Pytest
│       ├── requirements.txt  # Lockfile do backend (pip freeze)
│       └── tests/
│           ├── conftest.py   # Define APP_ENV=test antes dos imports
│           ├── test_config.py
│           ├── test_health.py
│           ├── test_chat.py
│           ├── test_transcribe.py
│           └── test_synthesize.py
└── openspec/
    ├── config.yaml
    ├── project.md            # Contexto do projeto (fonte de verdade do OpenSpec)
    ├── specs/                # Especificações promovidas (vazio até o arquivamento)
    └── changes/
        ├── archive/
        └── project-foundation/
            ├── proposal.md
            ├── design.md
            ├── tasks.md
            ├── ROADMAP.md
            └── specs/
                ├── estrutura-projeto/
                ├── qualidade-testes/
                └── seguranca-configuracao/
```

Diretórios gerados e ignorados pelo Git (`node_modules/`, `.next/`, `.venv/`, `__pycache__/`, `.pytest_cache/`) não aparecem acima.

## Fronteira frontend ↔ backend

- O frontend fala com o backend por HTTP. A base URL vem de `NEXT_PUBLIC_API_URL` (validada com Zod em `apps/web/lib/config.ts`, padrão `http://localhost:8000`).
- Os formatos de requisição/resposta serão definidos por change, com Zod no frontend e esquemas Pydantic no backend — nunca por inferência a partir de exemplos.
- Endpoints: `GET /health` (HTTP 200 com `{"status": "ok", "service": "koinonia-ai-assistant", "environment": "<APP_ENV>", "rvc": {"available": false, "reason": "...", "provider": null, "model": null, "fallback_reason": null}}`), `POST /chat` (mensagem + histórico → resposta do LLM), `POST /transcribe` (áudio → texto pt-BR) e `POST /synthesize` (texto → áudio MP3 pt-BR, ou WAV com a voz RVC quando um provedor está ativo; cabeçalho `X-Koinonia-RVC: converted | unavailable | disabled`).
- O backend é sem estado: o histórico da conversa vive no frontend, em memória durante a sessão, e é enviado em cada `POST /chat`. O áudio da síntese passa por `services/audio_pipeline.py` — ponto de extensão onde a camada RVC converte o áudio com a voz personalizada quando o `LocalRVCProvider` está disponível; sem modelo, o áudio original é devolvido sem alteração.

## Responsabilidades no backend

| Camada | Papel | Exemplo |
| --- | --- | --- |
| `app/main.py` | Monta a aplicação FastAPI e registra os routers | `app` |
| `app/config.py` | Lê e valida variáveis de ambiente | `Settings`, `settings` |
| `app/routers/` | Rotas HTTP, sem lógica de negócio | `routers/health.py` |
| `app/services/` | Lógica de negócio | `services/llm.py`, `services/transcription.py`, `services/speech.py` |
| `app/schemas/` | Modelos Pydantic de requisição/resposta | `schemas/health.py` |
| `app/models/` | Modelos de domínio futuros (nesta fundação, apenas o pacote com documentação; os modelos de dados são os esquemas em `app/schemas/`) | — |

Essa separação prepara o Strategy Pattern dos provedores RVC (`LocalRVCProvider` / `ColabRVCProvider`) sem criá-los agora.

## Provedor RVC local

Implementado na change `rvc-provider-local` (investigação em `openspec/changes/archive/2026-12-08-rvc-provider-local/INVESTIGATION.md`):

- `services/voice_provider.py` — interface `VoiceProvider` e `LocalRVCProvider`, com registro do provedor configurado no lifespan (`set_default_provider` / `get_default_provider`).
- `services/rvc_engine.py` — `PersistentRVCEngine` (motor em processo, pré-carregado, uma conversão por vez, duração real medida) e `ApplioInferenceBackend` (adaptador do `VoiceConverter` do Applio, importado somente por leitura a partir de `RVC_APPLIO_PATH`, com verificação da assinatura de `convert_audio` em carga).
- `services/rvc_params.py` — `RVCConversionParams` com validação (padrões: `rmvpe`, `0`, `0.75`, `1`, `0.5`, `3`).
- `services/audio_format.py` — decodificação MP3 → WAV 16 kHz mono com o binário `ffmpeg` do sistema.
- `services/audio_pipeline.py` — aplica o provedor ao áudio da síntese; sem provedor ou com falha, devolve o áudio original com status `disabled`/`unavailable`.
- Sem modelo configurado, o backend sobe e `GET /health` mostra `rvc.available: false` com o motivo explícito. Modelos só por caminho (variáveis `RVC_MODEL_PATH`/`RVC_INDEX_PATH`), fora do repositório.

## Provedor RVC no Colab

Implementado na change `rvc-provider-colab` (contrato do endpoint e fluxo manual em `openspec/changes/archive/2026-12-09-rvc-provider-colab/COLAB_SETUP.md`), verificada com o Colab real em 2026-12-09 (tarefa 3.4) e arquivada:

- `services/voice_provider.py` — `ColabRVCProvider` atrás da mesma interface `VoiceProvider`: converte por HTTP contra o endpoint do notebook no Colab (um POST por segmento, WAV no corpo, parâmetros RVC por query, só biblioteca padrão com `urllib`); segmenta com `audio_segments` no mesmo limite `RVC_SEGMENT_SECONDS`; após uma falha, marca-se indisponível até o reinício do backend. `build_colab_rvc_provider(settings)` nunca levanta: sem `RVC_COLAB_ENDPOINT_URL`, devolve um provedor indisponível com motivo explícito.
- Seleção do principal por ambiente: `RVC_PROVIDER` (`rvc-local` padrão | `rvc-colab`); valor inválido derruba o backend na inicialização. O lifespan constrói os dois provedores e registra principal e fallback (`set_default_provider` / `set_fallback_provider`).
- `services/audio_pipeline.py` — tenta o principal e, em falha ou indisponibilidade, o fallback uma vez na mesma requisição; sem os dois, devolve o áudio original com `unavailable` e motivo explícito.
- `GET /health` — `rvc.provider` é o provedor ativo, `rvc.model` o modelo ativo e `rvc.fallback_reason` o motivo do fallback quando o principal caiu e o local assumiu. O protocolo `VoiceProvider` ganhou a propriedade `model_name`, e a saúde não acessa mais `provider.engine` diretamente.
- `components/ProviderStatus.tsx` — exibe o motivo do fallback quando `fallback_reason` está presente, sem mudança de layout.
- O provedor Colab é **experimental**: nenhuma automação de sessão do Colab, nenhum túnel automático, nenhum keep-alive — a URL do endpoint é informada manualmente a cada sessão; sem ela, o backend usa o local.

## Interface JARVIS

Implementada na change `jarvis-interface` (só frontend; o backend não muda):

- `components/AudioOrb.tsx` — esfera animada do console: anéis concêntricos e núcleo ciano cuja escala e brilho seguem o nível de áudio real. O nível é lido por `requestAnimationFrame` e escrito direto no DOM (sem re-render por quadro); o mapeamento nível → estilo é a função pura `levelToOrbStyle`, testável sem animação. `role="img"` com `aria-label` do estado; `prefers-reduced-motion` desativa a animação. A esfera é o fallback do avatar quando o modelo não está disponível.
- `components/LiliAvatar.tsx` (change `avatar-lili`) — avatar 3D da Lili com `three` + `@react-three/fiber`: carrega o `.glb` por URL configurável (`NEXT_PUBLIC_AVATAR_MODEL_URL`, padrão `/avatar/lili.glb`) e, quando o modelo falta ou falha, avisa por `onLoadError` para o console voltar à esfera. A cena usa `Canvas` transparente com câmera fixa, enquadramento por `Box3` e luz ambiente + direcional + rim ciano; o loop `useFrame` aplica o nível de áudio na boca, o piscar e o movimento idle. `role="img"` com `aria-label` do estado; canvas `aria-hidden`, sem foco. O modelo é gerado externamente (Avaturn, plano Basic gratuito) e nunca entra no repo (`.gitignore` ignora `*.glb`, `*.gltf`, `*.fbx`, `*.vrm`).
- `lib/avatar-loader.ts` — isola o `GLTFLoader` do `three` (URL configurável + `loadAvatarModel(url): Promise<GLTF>`), para o componente ser testável com o loader falso, sem WebGL em jsdom.
- `lib/avatar-motion.ts` — funções puras do movimento: `levelToJawOpen` (nível RMS → peso do `jawOpen`, com clamp; 0 com movimento reduzido), `smoothJawOpen` (suavização por quadro), `breathOffset`, `blinkWeight`, `headRotation` e `computeIdleMotion` (tudo zero com movimento reduzido).
- `lib/avatar-controls.ts` — lógica dependente do `three`, sem renderização: `findMouthControl` (blendshape `jawOpen` primeiro; senão o osso da mandíbula; senão nenhum), `findHeadBone`, `frameAvatar` (centraliza, apoia a base em y = 0, escala para altura 1,7), `applyJaw` e `applyBlink`.
- `lib/audio-level.ts` — fontes de nível de áudio com Web Audio `AnalyserNode`: `createMicrophoneLevelSource(stream)` (microfone, sem ligação à saída) e `createElementLevelSource(element)` (reprodução, com o analisador ligado à saída para o áudio continuar audível). Nível = RMS 0–1 com média móvel exponencial e piso de silêncio. A criação é tolerante: sem Web Audio, a fonte devolve nível 0.
- `components/ChatConversation.tsx` — integra o avatar (fonte do microfone enquanto grava, fonte do elemento de áudio enquanto reproduz) com fallback para a esfera quando o carregamento do modelo falha, o histórico como área rolável dedicada com rolagem automática para a mensagem mais recente e o compositor. A reprodução segmentada, os indicadores de latência e o tratamento de erros não mudam; o texto de cada trecho é revelado no histórico quando o áudio dele começa a tocar, e o texto restante é revelado mesmo se a voz falhar.
- `components/FullscreenToggle.tsx` — botão que alterna a Fullscreen API (chamadas guardadas em `lib/fullscreen.ts`), com estado sincronizado pelo evento `fullscreenchange`.
- `components/ProviderStatus.tsx` — mesmo comportamento (consulta ao `/health`, atualização manual), como faixa compacta no cabeçalho do console.
- `app/page.tsx` — layout console: tema escuro fixo, coluna única mobile-first, `h-dvh`, safe-area no topo e embaixo, skip link para a conversa.

## Modo de gravação (Reels)

Implementado na change `reels-recording` (só frontend; o backend não muda):

- `app/page.tsx` — estado `recording` na página: em modo de gravação, a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia não são renderizados, o título continua visível, aparece o indicador "Gravando" (ponto vermelho + texto) e o console ganha `max-w-[calc(100dvh_*_9_/_16)]` centralizado (enquadramento 9:16). Ativar a gravação entra em tela cheia e desativar sai dela; sair da tela cheia pelo Esc não desativa o modo de gravação.
- `components/RecordingToggle.tsx` — botão "Gravar Reels" / "Parar gravação" com `aria-pressed`; só alterna o estado, a tela cheia é efeito colateral na página.
- `components/DemoScript.tsx` — painel de demonstração (só em modo de gravação): um botão por fala fixa; o clique envia a mensagem pelo `sendMessage` da conversa; botões desativados enquanto a conversa está ocupada.
- `lib/demo-script.ts` — lista fixa `DEMO_SUGGESTIONS` (5 falas em português brasileiro).
- `lib/fullscreen.ts` — helper `enterFullscreen()` / `exitFullscreen()` com chamadas guardadas, usado pelo botão de tela cheia e pelo modo de gravação.
- O modo de gravação não captura vídeo no navegador: só prepara a tela para captura externa.

## Configuração e segurança

- **Frontend:** apenas `NEXT_PUBLIC_API_URL`. Nenhuma chave de API, em código, variável pública ou requisição.
- **Backend:** `APP_ENV` é obrigatória e validada na importação de `app.config` — sem ela, o processo falha com `RuntimeError: Variável(is) de ambiente obrigatória(s) ausente(s): APP_ENV`. `API_HOST`, `API_PORT` e `LOG_LEVEL` são opcionais, com padrões.
- **Git:** `.env`, credenciais, `*.pth`, `*.index`, arquivos de voz e gravações são ignorados (ver `.gitignore` na raiz).

## Qualidade e testes

- **Frontend:** TypeScript estrito (`tsc --noEmit`), ESLint, Prettier, Vitest + React Testing Library + jsdom. Comandos: `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test` (em `apps/web`).
- **Backend:** Pytest. Comando: `.venv/bin/python -m pytest -q` (em `apps/api`).
- **Raiz:** `npm run test` executa as duas suítes; `npm run typecheck`, `npm run lint`, `npm run format:check` e `npm run build:web` cobrem a verificação completa do frontend.
