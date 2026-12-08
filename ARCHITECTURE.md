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
│   │   │   ├── globals.css   # Tailwind CSS
│   │   │   ├── layout.tsx    # Layout raiz (pt-BR, metadados do projeto)
│   │   │   ├── page.tsx      # Página inicial — renderiza ChatConversation
│   │   │   └── page.test.tsx
│   │   ├── components/
│   │   │   ├── ChatConversation.tsx      # Conversa texto/voz, estados e erros
│   │   │   └── ChatConversation.test.tsx
│   │   ├── eslint.config.mjs
│   │   ├── lib/
│   │   │   ├── api.ts        # Cliente HTTP: /chat, /transcribe, /synthesize
│   │   │   ├── api.test.ts
│   │   │   ├── config.ts     # Config pública validada com Zod
│   │   │   └── config.test.ts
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
│       │       ├── voice_provider.py# Interface de provedor + LocalRVCProvider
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
- Endpoints: `GET /health` (HTTP 200 com `{"status": "ok", "service": "koinonia-ai-assistant", "environment": "<APP_ENV>", "rvc": {"available": false, "reason": "..."}}`), `POST /chat` (mensagem + histórico → resposta do LLM), `POST /transcribe` (áudio → texto pt-BR) e `POST /synthesize` (texto → áudio MP3 pt-BR, ou WAV com a voz RVC quando o provedor local está ativo; cabeçalho `X-Koinonia-RVC: converted | unavailable | disabled`).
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

## Configuração e segurança

- **Frontend:** apenas `NEXT_PUBLIC_API_URL`. Nenhuma chave de API, em código, variável pública ou requisição.
- **Backend:** `APP_ENV` é obrigatória e validada na importação de `app.config` — sem ela, o processo falha com `RuntimeError: Variável(is) de ambiente obrigatória(s) ausente(s): APP_ENV`. `API_HOST`, `API_PORT` e `LOG_LEVEL` são opcionais, com padrões.
- **Git:** `.env`, credenciais, `*.pth`, `*.index`, arquivos de voz e gravações são ignorados (ver `.gitignore` na raiz).

## Qualidade e testes

- **Frontend:** TypeScript estrito (`tsc --noEmit`), ESLint, Prettier, Vitest + React Testing Library + jsdom. Comandos: `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test` (em `apps/web`).
- **Backend:** Pytest. Comando: `.venv/bin/python -m pytest -q` (em `apps/api`).
- **Raiz:** `npm run test` executa as duas suítes; `npm run typecheck`, `npm run lint`, `npm run format:check` e `npm run build:web` cobrem a verificação completa do frontend.
