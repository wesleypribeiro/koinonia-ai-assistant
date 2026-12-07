# Proposal — project-foundation

## Why

O projeto Koinonia AI Assistant ainda não tem repositório, estrutura, convenções ou base de testes. Sem uma fundação explícita, cada funcionalidade de voz, interface e provedor RVC seria construída sobre decisões implícitas, com risco de acoplamento entre frontend e backend, vazamento de credenciais e retrabalho quando o segundo provedor entrar.

Esta change cria apenas a fundação: estrutura de monorepo, contratos de configuração e segurança, e a base de qualidade e testes. Ela não implementa conversa por voz, RVC, interface JARVIS ou gravação de Reels. Essas funcionalidades serão changes incrementais posteriores, apoiadas nesta base.

## What Changes

- Cria a estrutura inicial do repositório em `koinonia-ai-assistant/`, com separação clara entre frontend (Next.js) e backend (FastAPI), sem código de funcionalidade de produto.
- Define o layout de pastas, os gerenciadores e scripts padrão, e os arquivos de configuração de ambiente (com exemplos, sem segredos).
- Define as regras de `.gitignore` para modelos RVC (`.pth`, `.index`), arquivos de voz, gravações, credenciais e variáveis de ambiente.
- Estabelece a base de qualidade: TypeScript estrito, lint, formatação, Vitest + React Testing Library no frontend e Pytest no backend, com comandos de verificação reproduzíveis.
- Estabelece a base de segurança e configuração: chaves de API somente no backend, validação de entrada com Zod (frontend) e validação no backend, e fronteiras explícitas entre o que é público e o que é secreto.
- Cria a documentação mínima de fundação (`README.md`, `ARCHITECTURE.md` e este conjunto OpenSpec) e o roteiro de changes futuras em `ROADMAP.md`, sem implementar essas changes.
- Não cria autenticação, banco de dados, memória de longo prazo, app mobile, automação residencial, integrações de calendário/e-mail ou hospedagem de produção.

## Capabilities

### New Capabilities

- `estrutura-projeto`: estrutura do repositório, separação frontend/backend, scripts e documentação de fundação.
- `qualidade-testes`: base de qualidade e testes automatizados para frontend e backend, com verificação reproduzível.
- `seguranca-configuracao`: configuração por ambiente, gestão de segredos e validação de entrada na fundação do projeto.

### Modified Capabilities

- Nenhuma. Não há especificações existentes em `openspec/specs/`.

## Impact

- **Código novo (somente fundação):** esqueleto Next.js + FastAPI, arquivos de configuração, scripts de desenvolvimento, verificação e testes, e documentação. Nenhum endpoint de produto, nenhum provedor RVC e nenhuma tela de conversa.
- **Dependências:** Next.js, React, TypeScript, Tailwind CSS, Motion, Python, FastAPI, Zod, Vitest, React Testing Library e Pytest, nas versões a serem fixadas em `tasks.md` e registradas no design.
- **Sistemas afetados:** nenhum sistema externo. A fundação não chama OpenAI API, Edge TTS, Applio RVC ou Google Colab.
- **Riscos se esta change for adiada:** decisões de arquitetura tomadas implicitamente nas primeiras funcionalidades; mistura de segredos com código; testes adicionados tardiamente e com custo maior.
