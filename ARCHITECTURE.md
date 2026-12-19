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
│   │   │   ├── layout.tsx    # Layout raiz (pt-BR, metadados do projeto, PWA)
│   │   │   ├── page.tsx      # Página inicial — console JARVIS
│   │   │   └── page.test.tsx
│   │   ├── components/
│   │   │   ├── AudioOrb.tsx            # Esfera animada (reage ao áudio real)
│   │   │   ├── AudioOrb.test.tsx
│   │   │   ├── BackendUrlSettings.tsx  # Endereço do backend configurável
│   │   │   ├── BackendUrlSettings.test.tsx
│   │   │   ├── ChatConversation.tsx    # Conversa texto/voz, estados e erros
│   │   │   ├── ChatConversation.test.tsx
│   │   │   ├── DemoScript.tsx          # Painel de demonstração (modo de gravação)
│   │   │   ├── DemoScript.test.tsx
│   │   │   ├── FullscreenToggle.tsx    # Botão de modo tela cheia
│   │   │   ├── FullscreenToggle.test.tsx
│   │   │   ├── ProviderStatus.tsx      # Faixa de status do provedor de voz
│   │   │   ├── ProviderStatus.test.tsx
│   │   │   ├── RecordingToggle.tsx     # Botão do modo de gravação
│   │   │   ├── RecordingToggle.test.tsx
│   │   │   ├── ServiceWorkerRegister.tsx # Registro do service worker (PWA)
│   │   │   ├── TaskListPanel.tsx     # Painel somente leitura da lista local
│   │   │   ├── TaskListPanel.test.tsx
│   │   │   ├── WakeWordListener.tsx    # Escuta por voz: estados e botão
│   │   │   └── WakeWordListener.test.tsx
│   │   ├── eslint.config.mjs
│   │   ├── lib/
│   │   │   ├── api.ts        # Cliente HTTP: /chat, /transcribe, /synthesize, /health
│   │   │   ├── api.test.ts
│   │   │   ├── audio-level.ts      # Nível de áudio em tempo real (Web Audio)
│   │   │   ├── audio-level.test.ts
│   │   │   ├── config.ts     # Config pública validada com Zod + endereço editável
│   │   │   ├── config.test.ts
│   │   │   ├── demo-script.ts      # Falas fixas de demonstração (Reels)
│   │   │   ├── demo-script.test.ts
│   │   │   ├── fullscreen.ts       # Helper da Fullscreen API
│   │   │   ├── fullscreen.test.ts
│   │   │   ├── openwakeword-engine.ts # Motor openWakeWord (ONNX Runtime Web)
│   │   │   ├── openwakeword-engine.test.ts
│   │   │   ├── pwa.test.ts   # Validação do manifesto e do service worker
│   │   │   ├── sentences.ts  # Divisão da resposta em trechos por frase
│   │   │   ├── sentences.test.ts
│   │   │   ├── wake-word.ts        # Interface WakeWordEngine (Strategy)
│   │   │   ├── wake-word-audio.ts  # Amostras de áudio: conversão e reamostragem
│   │   │   ├── wake-word-audio.test.ts
│   │   │   ├── wake-word-capture.ts # Microfone: getUserMedia + AudioWorklet
│   │   │   └── wake-word-capture.test.ts
│   │   ├── next-env.d.ts   # Gerado pelo Next.js
│   │   ├── next.config.ts
│   │   ├── package.json
│   │   ├── package-lock.json # Lockfile do frontend
│   │   ├── public/           # Arquivos estáticos do scaffold
│   │   │   ├── icons/        # Ícones da PWA (192/512, gerados com PIL)
│   │   │   ├── manifest.webmanifest # Manifesto PWA
│   │   │   ├── ort/          # .wasm do ONNX Runtime Web (copiado no postinstall)
│   │   │   ├── sw.js         # Service worker (cache só da interface)
│   │   │   └── wake-word/    # Modelos .onnx do openWakeWord (nunca versionados)
│   │   ├── scripts/
│   │   │   ├── copy-ort-wasm.mjs         # Copia os .wasm para public/ort/
│   │   │   └── fetch-wake-word-models.mjs # Baixa e verifica os extratores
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
│       │   │   ├── tasks.py      # GET /tasks (somente leitura)
│       │   │   ├── transcribe.py # POST /transcribe
│       │   │   └── synthesize.py # POST /synthesize
│       │   ├── schemas/
│       │   │   ├── health.py        # HealthResponse (Pydantic)
│       │   │   ├── chat.py          # ChatRequest/ChatResponse/ChatMessage/ChatAction
│       │   │   ├── tasks.py         # TaskResponse/TaskListResponse
│       │   │   ├── transcription.py # TranscriptionResponse
│       │   │   └── synthesis.py     # SynthesisRequest
│       │   └── services/
│       │       ├── health.py        # Lógica do estado de saúde (inclui RVC)
│       │       ├── llm.py           # LLM (OpenAI API) + laço de tool calling
│       │       ├── tasks.py         # Lista local: JSON atômico fora do Git
│       │       ├── tools.py         # Ferramentas da lista para o modelo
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
│           ├── test_tasks.py
│           ├── test_tools.py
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

- O frontend fala com o backend por HTTP. A base URL vem de `NEXT_PUBLIC_API_URL` (validada com Zod em `apps/web/lib/config.ts`, padrão `http://localhost:8000`), com override editável na interface (`getApiBaseUrl()`, persistido em `localStorage` — change `versoes-fedora-android`).
- Os formatos de requisição/resposta serão definidos por change, com Zod no frontend e esquemas Pydantic no backend — nunca por inferência a partir de exemplos.
- Endpoints: `GET /health` (HTTP 200 com `{"status": "ok", "service": "koinonia-ai-assistant", "environment": "<APP_ENV>", "rvc": {"available": false, "reason": "...", "provider": null, "model": null, "fallback_reason": null}}`), `POST /chat` (mensagem + histórico → resposta do LLM + `actions` executadas), `GET /tasks` (lista local de tarefas, somente leitura), `POST /transcribe` (áudio → texto pt-BR) e `POST /synthesize` (texto → áudio MP3 pt-BR, ou WAV com a voz RVC quando um provedor está ativo; cabeçalho `X-Koinonia-RVC: converted | unavailable | disabled`).
- O backend é sem estado para a conversa: o histórico vive no frontend, em memória durante a sessão, e é enviado em cada `POST /chat`. A única persistência é a lista local de tarefas (change `lista-local-tarefas`), num arquivo JSON local fora do Git — ver a seção própria abaixo. O áudio da síntese passa por `services/audio_pipeline.py` — ponto de extensão onde a camada RVC converte o áudio com a voz personalizada quando o `LocalRVCProvider` está disponível; sem modelo, o áudio original é devolvido sem alteração.

## Responsabilidades no backend

| Camada          | Papel                                                                                                                                | Exemplo                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| `app/main.py`   | Monta a aplicação FastAPI e registra os routers                                                                                      | `app`                                                                |
| `app/config.py` | Lê e valida variáveis de ambiente                                                                                                    | `Settings`, `settings`                                               |
| `app/routers/`  | Rotas HTTP, sem lógica de negócio                                                                                                    | `routers/health.py`                                                  |
| `app/services/` | Lógica de negócio                                                                                                                    | `services/llm.py`, `services/transcription.py`, `services/speech.py` |
| `app/schemas/`  | Modelos Pydantic de requisição/resposta                                                                                              | `schemas/health.py`                                                  |
| `app/models/`   | Modelos de domínio futuros (nesta fundação, apenas o pacote com documentação; os modelos de dados são os esquemas em `app/schemas/`) | —                                                                    |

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

## Ativação por voz (wake word)

Implementada na change `versoes-fedora-android` (só frontend; o backend não muda):

- `lib/wake-word.ts` — interface `WakeWordEngine` (Strategy, como os provedores RVC): `start()` (carrega os modelos na primeira vez e abre o microfone), `stop()` (libera o microfone), `setPaused()` (pausa só a inferência), `onDetection()` (evento de detecção com pontuação e limiar) e as propriedades `available` / `unavailableReason` / `listening`. Sem o modelo da palavra, `start()` não levanta erro: o motor fica indisponível com o motivo explícito e a escuta fica desligada. `createWakeWordEngine()` cria o motor openWakeWord; nada toca o microfone ou a rede antes do primeiro `start()`.
- `lib/openwakeword-engine.ts` — `OpenWakeWordEngine` + `OpenWakeWordPipeline`: os três estágios do openWakeWord via ONNX Runtime Web (WASM, `onnxruntime-web` 1.31.1, carregado por import dinâmico só ao ligar a escuta): `melspectrogram.onnx` (trecho de 1280 amostras int16 → quadros mel de 32 bandas, com `x/10 + 2`), `embedding_model.onnx` (janela de 76 quadros → embedding de 96) e `lili.onnx` (últimos 16 embeddings → pontuação 0–1, com confirmação após quatro leituras consecutivas a partir de 0,90 por padrão). As 5 primeiras pontuações são zeradas (aquecimento, como no Python) e há debounce de 2 s entre detecções. Os `.wasm` do runtime são copiados para `public/ort/` no `postinstall` (`scripts/copy-ort-wasm.mjs`); o motor usa 1 thread, sem exigir isolamento cross-origin. Os modelos são arquivos locais em `public/wake-word/` (caminho configurável por `NEXT_PUBLIC_WAKE_WORD_MODEL_URL`, padrão `/wake-word`); os extratores são os públicos da release v0.5.1 do openWakeWord (baixados e verificados por SHA-256 — `scripts/fetch-wake-word-models.mjs`); o `lili.onnx` é treinado e entregue como arquivo local, nunca versionado (`.gitignore` ignora `*.onnx`).
- `lib/wake-word-capture.ts` — `createMicrophoneCapture()`: `getUserMedia` a 16 kHz mono + `AudioContext` + `AudioWorklet` (processador em `public/wake-word/capture.js`, carregado da mesma origem pela diretiva `script-src` atual). Os quadros chegam como float32; o motor reamostra quando o contexto não roda a 16 kHz e acumula trechos de 80 ms (`lib/wake-word-audio.ts`: `floatToInt16`, `resampleToSampleRate`, `SampleAccumulator` — funções puras, testadas com amostras como dados).
- `components/WakeWordListener.tsx` — estados `ouvindo` | `ativada` | `conversando` | `inativa`, sempre em texto e anunciados por `role="status"`, com o botão "Ligar escuta" / "Desligar escuta" (`aria-pressed`, alvo de 44 px). Ao detectar "Lili", chama `onWakeWord` (a gravação por voz existente); a detecção é pausada enquanto a conversa não está em espera; sem voz no microfone por ~8 s após a ativação, chama `onActivationTimeout` (a gravação é descartada sem chamar o backend). Após duas leituras RMS consecutivas acima de 0,025 a cada 100 ms, 1,3 s de silêncio encerra o pedido ativado por voz. O limite é 60 s com fala. A captura manual continua por botão. A ponte `lib/listening-shell.ts` serializa as chamadas de `set_listening` para evitar inversão entre ligar e desligar. Com `prefers-reduced-motion`, a escuta funciona igual — o indicador é texto, não animação.
- `components/ChatConversation.tsx` — renderiza o `WakeWordListener` e liga a ativação ao fluxo de voz existente (`startRecording`); `cancelRecording()` descarta a gravação ativada sem pedido (`discardRecordingRef`, verificado no `onstop` do `MediaRecorder`). O áudio anterior à ativação nunca é enviado: a gravação só começa depois da detecção. Com a escuta desligada (padrão), a conversa funciona exatamente como antes; o motor pode ser injetado por prop (`wakeWordEngine`) para os testes.
- `components/BackendUrlSettings.tsx` — rodapé com o endereço do backend em uso e o campo "Configurar endereço do backend" (persistido em `localStorage`, validado com Zod; limpar restaura o padrão). `lib/api.ts` usa `getApiBaseUrl()` em todas as chamadas.
- Testes: `lib/wake-word-audio.test.ts`, `lib/openwakeword-engine.test.ts` (pipeline com sessões falsas e amostras como dados; motor falso de microfone; indisponibilidade sem o `lili.onnx`), `lib/wake-word-capture.test.ts` (Web Audio falsa), `components/WakeWordListener.test.tsx` (todos os estados, pausa, retorno por silêncio, desligamento) e `components/ChatConversation.test.tsx` (fluxo por ativação = fluxo por botão; cancelamento por silêncio sem chamar o backend). Nenhum teste exige microfone, alto-falante ou modelo real. Latência medida com os extratores reais nesta VM: ~6,9 ms por trecho de 80 ms aquecido; a primeira pontuação só existe após ~2,6 s de áudio (76 quadros mel + 16 embeddings de contexto).

## PWA — instalável no navegador

Implementada na change `versoes-fedora-android` (tarefa 2.1, complemento):

- `public/manifest.webmanifest` — nome "Lili AI", `display: standalone`, cores `#05080f`, ícones 192/512 em `public/icons/` (orbe ciano sobre o fundo do console, gerados com PIL) + ícone maskable.
- `public/sw.js` — service worker: cache offline só da interface (app shell e estáticos); navegação com rede primeiro e fallback para o cache; chamadas ao backend nunca são cacheadas (só `GET` do mesmo domínio entram no cache).
- `components/ServiceWorkerRegister.tsx` — registra o `/sw.js` ao montar (nada faz sem suporte ou em teste); `app/layout.tsx` referencia o manifesto nos metadados.
- `lib/pwa.test.ts` — valida o manifesto (JSON, campos, ícones com os tamanhos declarados) e o service worker (tratadores de instalação, ativação e busca).
- **Limitação documentada: a escuta NÃO funciona com o app fechado** — o service worker não captura microfone e a página escondida é congelada pelo navegador. Com o app aberto e visível, a escuta funciona normalmente. A escuta em segundo plano usa o aplicativo Tauri — ver a seção seguinte.

## Versões Fedora e Android (Tauri)

Implementadas na change `versoes-fedora-android` (tarefas 3.1–3.4, 4.1–4.4):

- `apps/desktop/src-tauri/` — projeto Tauri 2.13.0. `src/main.rs` é só um invólucro fino; a lógica fica em `src/lib.rs` (`pub fn run()`, com `#[cfg_attr(mobile, tauri::mobile_entry_point)]`) — o build Android compila o alvo `--lib`, e sem `lib.rs` ele falha com "no library targets found in package". `src/config.rs` (configuração persistida), `src/tray.rs` (bandeja, só desktop), `src/sidecar.rs` (backend acompanhante), `src/listening.rs` (estado da escuta), `src/commands.rs` (comandos ao app web) e `src/mobile.rs` (plugin do serviço em primeiro plano, só Android). `tauri.conf.json`: `frontendDist: ../../web/out`, `devUrl: http://localhost:3000`, alvos `appimage` e `rpm` (`.rpm` com dependência `webkit2gtk4.1`), CSP com `connect-src http: https:` (o endereço do backend varia por versão).
- `apps/desktop/scripts/build-frontend.sh` — `beforeBuildCommand`: roda `next build` com `TAURI_BUILD=1` (exportação estática em `apps/web/out/`) e exige `out/index.html`. `apps/web/next.config.ts` liga `output: "export"` e desliga `cacheComponents`/`partialPrefetching` só com `TAURI_BUILD=1` — o build web normal não muda.
- **Sidecar (Fedora):** `sidecar.rs` resolve o Python do Applio (config, `LILI_APPLIO_PYTHON` ou o caminho padrão do Fedora) e o diretório de `apps/api`, sobe `uvicorn app.main:app --host <config> --port <config>`, espera o backend por TCP (30 s) e emite `lili://sidecar-status` (`starting|ready|failed`); mata o processo ao sair. O backend é empacotado como recurso (`api/app`, `pyproject.toml`, `requirements.txt`) — o `.env` NÃO é empacotado. Se falhar, o app avisa e continua com o backend manual.
- **Bandeja (Fedora):** menu Abrir / Ligar-Desligar escuta / Sair, ícone distinto por estado, fechar a janela esconde o app (`close_to_tray`, padrão verdadeiro). A escuta continua com a janela oculta: a webview do WebKitGTK não é suspensa — sem captura nativa em Rust nesta v1.
- **Android:** `gen/android/` gerado por `cargo tauri android init` (pacote `dev.koinonia.lili_ai`, minSdk 24, SDK 36). `LiliListeningService.kt` (serviço em primeiro plano tipo microfone, `START_NOT_STICKY`, `PARTIAL_WAKE_LOCK`, notificação persistente) + `LiliListeningPlugin.kt` (plugin `lili-listening`). O serviço NÃO captura áudio — só segura o processo vivo; a detecção continua na webview. `AndroidManifest.xml` com as permissões (`RECORD_AUDIO`, serviço em primeiro plano, notificação) e `usesCleartextTraffic=true` (o backend na Wi-Fi é HTTP).
- **Backend:** `API_HOST` aceita `127.0.0.1` (padrão), `0.0.0.0`, `localhost` e IPs válidos (validado na inicialização; inválido falha com `RuntimeError`); `app/main.py` tem o bloco `if __name__ == "__main__"` que sobe o uvicorn com `settings.host/port` (antes, o `API_HOST` era lido mas nunca usado). O CORS aceita `tauri://localhost` e `https://tauri.localhost` além de `http://localhost:3000` e `http://127.0.0.1:3000`.
- Testes: `cargo test` (18, config/sidecar/escuta, sem microfone/aparelho), `cargo clippy`, `cargo fmt --check`; backend: 6 testes novos de `API_HOST` + 4 de CORS Tauri em `apps/api/tests/`.
- **Limitação documentada:** o build do APK não rodou nesta VM (a rede Java do sandbox bloqueia o download do Gradle e das dependências; o `.so` Rust já compila, 28,8 MB, e o Kotlin compila standalone); o `.rpm` de debug (77 MiB) foi gerado com o `beforeBuildCommand` real e o AppImage precisa de FUSE (ausente nesta VM).

## Modo de gravação (Reels)

Implementado na change `reels-recording` (só frontend; o backend não muda):

- `app/page.tsx` — estado `recording` na página: em modo de gravação, a faixa de status do provedor, o painel da lista de tarefas, o rodapé com a URL do backend e o botão de tela cheia não são renderizados, o título continua visível, aparece o indicador "Gravando" (ponto vermelho + texto) e o console ganha `max-w-[calc(100dvh_*_9_/_16)]` centralizado (enquadramento 9:16). Ativar a gravação entra em tela cheia e desativar sai dela; sair da tela cheia pelo Esc não desativa o modo de gravação.
- `components/RecordingToggle.tsx` — botão "Gravar Reels" / "Parar gravação" com `aria-pressed`; só alterna o estado, a tela cheia é efeito colateral na página.
- `components/DemoScript.tsx` — painel de demonstração (só em modo de gravação): um botão por fala fixa; o clique envia a mensagem pelo `sendMessage` da conversa; botões desativados enquanto a conversa está ocupada.
- `lib/demo-script.ts` — lista fixa `DEMO_SUGGESTIONS` (5 falas em português brasileiro).
- `lib/fullscreen.ts` — helper `enterFullscreen()` / `exitFullscreen()` com chamadas guardadas, usado pelo botão de tela cheia e pelo modo de gravação.
- O modo de gravação não captura vídeo no navegador: só prepara a tela para captura externa.

## Lista local de tarefas (comandos de voz)

Implementada na change `lista-local-tarefas` (aprovada por Wesley em 2026-12-17 com as quatro recomendações: sem disparo falado na v1, JSON local, painel somente leitura, vencimento opcional; calendário externo e automação residencial fora). Verificação no Fedora (tarefa 4.2) pendente.

- `services/tasks.py` — `TaskStore`: lista persistida num arquivo JSON local (`TASKS_FILE_PATH`, padrão `apps/api/data/tarefas.json`, fora do Git), escrita atômica (temporário + rename), lock em memória e relógio injetável. Arquivo ausente é lista vazia; arquivo corrompido é preservado, o erro vai para o log, a leitura responde vazia e as escritas são recusadas com `TaskStoreError` em vez de sobrescrever dados recuperáveis. Busca por título ignora maiúsculas e acentos e aceita correspondência parcial.
- `services/tools.py` — `TaskTools`: as únicas ferramentas são `criar_tarefa`, `listar_tarefas` (`hoje` | `pendentes` | `todas`), `concluir_tarefa` e `apagar_tarefa`, com definições de tool calling e validação de argumentos no backend. Erro de ferramenta (argumento inválido, título ambíguo/inexistente) volta como resultado de erro para o modelo explicar falando — nunca HTTP 500. Ação bem-sucedida gera um resumo legível para o campo `actions` da resposta.
- `services/llm.py` — laço de tool calling limitado a 4 rodadas de ferramentas por resposta; atingido o limite, uma última chamada sem ferramentas pede o texto final (sem laço infinito). A cada chamada, o backend acrescenta ao contexto a data/hora atuais no fuso da lista (`TASKS_TIMEZONE`, padrão `America/Sao_Paulo`) e as instruções da lista — incluindo pedir confirmação antes de apagar — mesmo com `SYSTEM_PROMPT` próprio.
- `routers/tasks.py` — `GET /tasks` somente leitura, nas mesmas origens CORS da API; escrita só pelas ferramentas da conversa, para o comportamento ser um só. O `POST /chat` devolve também `actions` (ferramenta + resumo); clientes antigos ignoram o campo.
- `components/TaskListPanel.tsx` — painel somente leitura no console (abaixo da faixa de status, recolhível): pendentes com vencimento primeiro e sem vencimento por último, concluídas de hoje riscadas, estado sempre em texto (vencida/concluída, nunca só cor). Recarrega ao montar, pelo botão "Atualizar" e quando uma resposta do chat traz `actions` (a página incrementa `refreshKey` via `onActionsExecuted` do `ChatConversation`). No modo de gravação do Reels o painel não é renderizado. Sem disparo falado do lembrete na v1 (decisão 1) — desenho da fase seguinte no `design.md` da change.

## Configuração e segurança

- **Frontend:** apenas `NEXT_PUBLIC_API_URL` e `NEXT_PUBLIC_WAKE_WORD_MODEL_URL`. Nenhuma chave de API, em código, variável pública ou requisição. O endereço do backend editável na interface é configuração pública (não é segredo) e vive só no `localStorage` do navegador. Os modelos de wake word (`.onnx`) são arquivos locais, nunca versionados.
- **Backend:** `APP_ENV` é obrigatória e validada na importação de `app.config` — sem ela, o processo falha com `RuntimeError: Variável(is) de ambiente obrigatória(s) ausente(s): APP_ENV`. `API_HOST`, `API_PORT` e `LOG_LEVEL` são opcionais, com padrões.
- **Git:** `.env`, credenciais, `*.pth`, `*.index`, `*.onnx`, arquivos de voz, gravações e a lista local de tarefas (`apps/api/data/`) são ignorados (ver `.gitignore` na raiz); os `.wasm` do ONNX Runtime Web copiados para `apps/web/public/ort/` também são ignorados (artefatos de instalação).

## Qualidade e testes

- **Frontend:** TypeScript estrito (`tsc --noEmit`), ESLint, Prettier, Vitest + React Testing Library + jsdom. Comandos: `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test` (em `apps/web`).
- **Backend:** Pytest. Comando: `.venv/bin/python -m pytest -q` (em `apps/api`).
- **Raiz:** `npm run test` executa as duas suítes; `npm run typecheck`, `npm run lint`, `npm run format:check` e `npm run build:web` cobrem a verificação completa do frontend.
