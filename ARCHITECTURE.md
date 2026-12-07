# Arquitetura — Koinonia AI Assistant (fundação)

Documento da change `project-foundation`. Decisões e racional completo em `openspec/changes/project-foundation/design.md`.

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
│   │   │   ├── page.tsx      # Página inicial — placeholder da fundação
│   │   │   └── page.test.tsx
│   │   ├── eslint.config.mjs
│   │   ├── lib/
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
│       │   │   └── health.py # GET /health
│       │   ├── schemas/
│       │   │   └── health.py # HealthResponse (Pydantic)
│       │   └── services/
│       │       └── health.py # Lógica do estado de saúde
│       ├── pyproject.toml    # Dependências com versões fixadas + config do Pytest
│       ├── requirements.txt  # Lockfile do backend (pip freeze)
│       └── tests/
│           ├── conftest.py   # Define APP_ENV=test antes dos imports
│           ├── test_config.py
│           └── test_health.py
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
- O único endpoint da fundação é `GET /health`, que responde HTTP 200 com `{"status": "ok", "service": "koinonia-ai-assistant", "environment": "<APP_ENV>"}`.

## Responsabilidades no backend

| Camada | Papel | Exemplo |
| --- | --- | --- |
| `app/main.py` | Monta a aplicação FastAPI e registra os routers | `app` |
| `app/config.py` | Lê e valida variáveis de ambiente | `Settings`, `settings` |
| `app/routers/` | Rotas HTTP, sem lógica de negócio | `routers/health.py` |
| `app/services/` | Lógica de negócio | `services/health.py` |
| `app/schemas/` | Modelos Pydantic de requisição/resposta | `schemas/health.py` |
| `app/models/` | Modelos de domínio futuros (nesta fundação, apenas o pacote com documentação; os modelos de dados são os esquemas em `app/schemas/`) | — |

Essa separação prepara o Strategy Pattern dos provedores RVC (`LocalRVCProvider` / `ColabRVCProvider`) sem criá-los agora.

## Configuração e segurança

- **Frontend:** apenas `NEXT_PUBLIC_API_URL`. Nenhuma chave de API, em código, variável pública ou requisição.
- **Backend:** `APP_ENV` é obrigatória e validada na importação de `app.config` — sem ela, o processo falha com `RuntimeError: Variável(is) de ambiente obrigatória(s) ausente(s): APP_ENV`. `API_HOST`, `API_PORT` e `LOG_LEVEL` são opcionais, com padrões.
- **Git:** `.env`, credenciais, `*.pth`, `*.index`, arquivos de voz e gravações são ignorados (ver `.gitignore` na raiz).

## Qualidade e testes

- **Frontend:** TypeScript estrito (`tsc --noEmit`), ESLint, Prettier, Vitest + React Testing Library + jsdom. Comandos: `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test` (em `apps/web`).
- **Backend:** Pytest. Comando: `.venv/bin/python -m pytest -q` (em `apps/api`).
- **Raiz:** `npm run test` executa as duas suítes; `npm run typecheck`, `npm run lint`, `npm run format:check` e `npm run build:web` cobrem a verificação completa do frontend.
