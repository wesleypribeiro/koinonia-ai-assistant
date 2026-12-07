# Koinonia AI Assistant

Assistente pessoal de inteligência artificial com voz personalizada, treinada com um modelo RVC no Applio. O objetivo inicial é produzir um Reels para as redes sociais da Koinonia Dev, demonstrando capacidades de desenvolvimento de software e inteligência artificial.

> Estado atual: **fundação do projeto** (change OpenSpec `project-foundation`). Existe apenas o esqueleto — frontend Next.js, backend FastAPI com `GET /health`, base de testes e regras de segurança. Conversa por voz, RVC, interface JARVIS e gravação de Reels são changes futuras (ver `openspec/changes/project-foundation/ROADMAP.md`).

## Pré-requisitos

| Ferramenta | Versão usada nesta fundação |
| --- | --- |
| Node.js | 24.22.1 |
| npm | 10.9.4 |
| Python | 3.12.3 |

## Instalação

```bash
# Frontend
cd apps/web
npm ci

# Backend
cd ../api
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

## Configuração

Copie os exemplos e preencha localmente. Nunca versione valores reais.

```bash
cp apps/web/.env.example apps/web/.env.local
cp apps/api/.env.example apps/api/.env
```

| Variável | Onde | Obrigatória | Descrição |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `apps/web` | Não (padrão: `http://localhost:8000`) | URL base do backend |
| `APP_ENV` | `apps/api` | Sim (`development` \| `test` \| `production`) | Ambiente de execução |
| `API_HOST` | `apps/api` | Não (padrão: `127.0.0.1`) | Host do backend |
| `API_PORT` | `apps/api` | Não (padrão: `8000`) | Porta do backend |
| `LOG_LEVEL` | `apps/api` | Não (padrão: `info`) | Nível de log |

Sem `APP_ENV`, o backend não inicia e falha com `RuntimeError` identificando a variável ausente.

## Desenvolvimento

```bash
# Terminal 1 — backend (na raiz do projeto)
npm run dev:api

# Terminal 2 — frontend (na raiz do projeto)
npm run dev:web
```

- Frontend: http://localhost:3000
- Backend: http://localhost:8000 — `GET /health` responde `{"status":"ok","service":"koinonia-ai-assistant","environment":"development"}`

## Verificação

Na raiz do projeto:

```bash
npm run typecheck     # TypeScript (frontend)
npm run lint          # ESLint (frontend)
npm run format:check  # Prettier (frontend)
npm run build:web     # build de produção do frontend
```

## Testes

```bash
npm test          # frontend (Vitest) + backend (Pytest)
npm run test:web  # só frontend
npm run test:api  # só backend
```

## Estrutura

```
koinonia-ai-assistant/
├── apps/
│   ├── web/   # Frontend: Next.js (App Router), React, TypeScript, Tailwind CSS
│   └── api/   # Backend: Python, FastAPI
├── openspec/  # Especificações (OpenSpec) e changes
├── ARCHITECTURE.md
└── README.md
```

Detalhes em [ARCHITECTURE.md](ARCHITECTURE.md).

## Segurança

- Chaves de API vivem **somente no backend**, por variável de ambiente. O frontend não contém, exibe ou envia chaves.
- `.env`, credenciais, modelos RVC (`*.pth`, `*.index`), arquivos de voz e gravações são ignorados pelo Git (ver `.gitignore`).
- Somente modelos de voz autorizados; modelos nunca são publicados.
- A instalação existente do Applio não é modificada por este projeto.

## Versões fixadas

- **Frontend:** Next.js 16.5.1, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.3, Zod 4.6.7, Vitest 5.1.2, React Testing Library 16.3.3, ESLint 10.16.0, Prettier 3.10.2. Lockfile: `apps/web/package-lock.json`.
- **Backend:** FastAPI 0.165.2, Uvicorn 0.56.0, Pydantic 2.14.4, Starlette 1.10.0, Pytest 9.2.0, HTTPX 0.29.0. Lockfile: `apps/api/requirements.txt` (gerado por `pip freeze`) e versões fixadas em `apps/api/pyproject.toml`.

## Desenvolvimento com OpenSpec (SDD)

Nenhuma funcionalidade é implementada antes da aprovação da especificação correspondente. O fluxo é: `proposal.md` → `specs/` → `design.md` → `tasks.md` → implementação → arquivamento em `openspec/changes/archive/`.

## Fora do escopo do MVP

Autenticação, banco de dados, memória de longo prazo, aplicativo mobile, automação residencial, integrações com calendários ou e-mails e hospedagem de produção.
