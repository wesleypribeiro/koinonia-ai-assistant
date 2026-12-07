# Design — project-foundation

## Context

Ver `proposal.md` — Why. Estado atual: não há repositório. Restrições que moldam o design:

- Duas runtimes distintas (Node/TypeScript no frontend, Python no backend) precisam conviver sem acoplamento.
- A voz RVC virá depois, com dois provedores (local e Colab). A fundação não pode assumir nenhum deles, mas também não pode dificultar a troca entre eles.
- O Applio existente não pode ser modificado permanentemente. O backend Python da fundação é um serviço próprio, separado da instalação do Applio.
- Modelos de voz, credenciais e gravações nunca podem entrar no versionamento.
- O objetivo inicial é um Reels; a interface e a latência importam, mas nesta change a prioridade é uma base testável, não a performance de voz.

## Goals / Non-Goals

**Goals:**

- Repositório que qualquer pessoa clone, instale e verifique com poucos comandos documentados.
- Fronteira nítida entre frontend e backend, com contrato explícito para a comunicação futura entre eles.
- Base de testes que falhe rápido quando a fundação quebrar.
- Segredos fora do Git desde o primeiro commit.

**Non-Goals:**

- Implementar conversa por voz ou texto, STT, LLM, TTS ou RVC.
- Implementar seleção de provedor, pré-carregamento de modelos ou conversão segmentada.
- Implementar interface JARVIS, esfera animada, histórico ou modo tela cheia.
- Definir hospedagem de produção, autenticação, banco de dados ou memória de longo prazo.
- Otimizar latência de conversão de voz (isso pertence às changes de RVC e de validação de benchmarks).

## Decisions

### 1. Monorepo com duas pastas de primeiro nível: `apps/web` e `apps/api`

**Decisão:** um único repositório, com `apps/web` (Next.js) e `apps/api` (FastAPI). Código compartilhado de tipos/contratos, quando existir, fica em local explícito e versionado, e não por importação cruzada entre as pastas.

**Racional:** mantém frontend e backend evoluindo juntos nas changes do OpenSpec, sem o custo operacional de dois repositórios. A separação por pasta preserva a possibilidade de deploy independente no futuro.

**Alternativas consideradas:**
- Dois repositórios — rejeitado: dobra o custo de sincronizar changes que atravessam frontend e backend.
- Uma única aplicação Next.js com rotas de API embutidas — rejeitado: o motor de voz é Python (RVC/Applio) e precisa de um processo Python próprio e persistente; embutir isso no Next.js acoplaria as runtimes.

### 2. Next.js com App Router, TypeScript estrito e Tailwind CSS no frontend

**Decisão:** App Router, `strict: true` no TypeScript, Tailwind CSS para estilos e Motion apenas onde houver animação real. Zod para validação de dados que cruzam a fronteira frontend/backend.

**Racional:** App Router é o padrão atual do Next.js; TypeScript estrito e Zod reduzem erros de contrato antes da integração com o backend.

**Alternativas consideradas:**
- Pages Router — rejeitado: legado para um projeto novo.
- TypeScript sem `strict` — rejeitado: adia erros de tipo para a integração.

### 3. FastAPI em Python, com separação por módulos desde o início

**Decisão:** `apps/api` com estrutura por responsabilidade (rotas, serviços, modelos/esquemas e configuração), sem lógica de negócio nas rotas. Um endpoint de saúde (`/health`) é o único endpoint da fundação, para provar que o serviço sobe e responde.

**Racional:** FastAPI é a escolha declarada no contexto e oferece validação e documentação automática. A separação por módulos prepara o Strategy Pattern dos provedores RVC sem criá-los agora.

**Alternativas consideradas:**
- Flask — rejeitado: menos suporte nativo a validação assíncrona e esquemas.
- Um único arquivo `main.py` com tudo — rejeitado: vira débito técnico imediato quando os provedores chegarem.

### 4. Comunicação frontend ↔ backend por HTTP com contrato versionado em tipos

**Decisão:** o frontend fala com o backend por HTTP, com base URL configurável por ambiente. Os formatos de requisição/resposta serão definidos por change (com Zod no frontend e esquemas no backend), nunca por inferência a partir de exemplos.

**Racional:** permite trocar o provedor de voz no backend sem tocar no frontend, desde que o contrato seja mantido.

**Alternativas consideradas:**
- WebSocket desde a fundação — rejeitado: prematuro; streaming de áudio será decidido na change de conversa por voz, quando houver requisito real.

### 5. Qualidade como comando, não como intenção

**Decisão:** scripts únicos e documentados para `typecheck`, `lint`, `test` e `test:backend` / `test:frontend`, executáveis localmente. Cada grupo de tarefas em `tasks.md` entrega seus testes junto com o código.

**Racional:** se a verificação não for um comando, ela não acontece. Vitest + React Testing Library e Pytest são as ferramentas declaradas no contexto.

**Alternativas consideradas:**
- Testes somente no final do projeto — rejeitado: contraria SDD e os critérios de aceitação desta change.

### 6. Segredos somente no backend, por variáveis de ambiente

**Decisão:** nenhuma chave de API no frontend, no repositório ou em arquivos versionados. `.env.example` documenta os nomes das variáveis sem valores reais. O backend lê segredos do ambiente e falha de forma explícita quando uma variável obrigatória falta.

**Racional:** é a regra de segurança declarada no contexto e a forma mais simples de cumpri-la desde o primeiro commit.

## Risks / Trade-offs

- **Versões de dependências divergirem entre a escrita da spec e a aplicação** → Mitigação: fixar as versões no momento da aplicação, registrar as versões instaladas e manter o `lockfile` versionado.
- **Estrutura de pastas virar overengineering** → Mitigação: criar somente as pastas que as tarefas usam; não antecipar pastas de funcionalidades futuras.
- **Frontend e backend evoluírem com contratos implícitos** → Mitigação: cada change futura que cruzar a fronteira SHALL atualizar o contrato (Zod + esquema FastAPI) e seus testes.
- **Colab tratado como dependência da fundação** → Mitigação: a fundação não depende do Colab, não o chama e não inclui credencial dele. O provedor Colab é uma change futura e experimental.
- **Instalação do Applio ser tocada por acidente** → Mitigação: a fundação não referencia caminhos do Applio; a integração RVC, quando chegar, SHALL documentar o caminho de leitura dos modelos sem modificar a instalação.
- **Benchmarks existentes serem tratados como garantia** → Mitigação: os números do contexto (local: primeira 18,34 s, média aquecida 5,40 s; Colab T4: primeira 8,01 s, média 0,34 s, áudio de ~5 s) são reproduzidos apenas como referência histórica, não como meta. A validação com entradas diferentes pertence a uma change futura.

## Migration Plan

Não há migração: é o primeiro estado do repositório. Rollback é apagar o esqueleto criado e recomeçar a partir desta change, sem dados de usuário envolvidos.

## Open Questions

- **Gerenciador de pacotes Node:** npm, pnpm ou bun? Decidir no início da aplicação e registrar a escolha; não muda specs, design ou tarefas, apenas o comando de instalação.
- **Versão exata do Python e do Node:** fixar no início da aplicação (ex.: Python 3.11+ e Node 20+) e registrar no `README.md`.
- **Onde o backend Python vai rodar em desenvolvimento no Fedora:** `venv` local é o padrão assumido; se for necessário container, isso será uma decisão documentada na aplicação, sem mudar os requisitos desta change.
