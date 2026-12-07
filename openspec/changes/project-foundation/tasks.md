# Tasks — project-foundation

> Aplicar somente após aprovação desta proposta. Nenhuma tarefa implementa conversa, RVC, TTS ou interface JARVIS.

## 1. Repositório e estrutura

- [x] 1.1 Criar o repositório com `apps/web` e `apps/api` e verificar que a árvore de pastas corresponde a `specs/estrutura-projeto/spec.md`
- [x] 1.2 Criar `.gitignore` com `.env`, credenciais, `*.pth`, `*.index`, arquivos de voz e gravações, e verificar com `git status` que esses arquivos são ignorados
- [x] 1.3 Criar `.env.example` no frontend e no backend, sem valores reais, e verificar que cada variável obrigatória está documentada

## 2. Frontend (Next.js)

- [x] 2.1 Inicializar o projeto Next.js com App Router, TypeScript estrito e Tailwind CSS em `apps/web`, e verificar que o comando de desenvolvimento inicia sem erro
- [x] 2.2 Configurar lint e formatação no frontend e verificar que os comandos de lint e de verificação de tipos passam em um projeto limpo
- [x] 2.3 Configurar Vitest e React Testing Library com um teste de exemplo que passa, e verificar executando a suíte de testes do frontend
- [x] 2.4 Configurar a base URL do backend por variável de ambiente no frontend, sem chave de API no frontend, e verificar que nenhuma chave aparece no código do frontend

## 3. Backend (FastAPI)

- [x] 3.1 Inicializar o projeto FastAPI em `apps/api` com separação entre rotas, serviços e configuração, e verificar que o serviço inicia sem erro
- [x] 3.2 Implementar `GET /health` retornando HTTP 200 e verificar com uma chamada HTTP real ao serviço em execução
- [x] 3.3 Implementar a validação de variáveis de ambiente obrigatórias na inicialização, com falha explícita que identifica a variável ausente, e verificar iniciando o backend sem uma variável obrigatória
- [x] 3.4 Configurar Pytest com um teste do endpoint `GET /health` que passa, e verificar executando a suíte de testes do backend

## 4. Qualidade, documentação e verificação final

- [x] 4.1 Escrever `README.md` com pré-requisitos, instalação, desenvolvimento, verificação e testes, e verificar seguindo apenas os passos do README em um ambiente limpo
- [x] 4.2 Escrever `ARCHITECTURE.md` com o diagrama de pastas e a fronteira frontend/backend, e verificar que ele corresponde à árvore real do repositório
- [x] 4.3 Fixar e registrar as versões de Node, Python e das dependências principais instaladas, e verificar que os lockfiles estão versionados
- [x] 4.4 Executar a sequência completa de verificação (tipos, lint, testes de frontend e backend) e verificar que todos os comandos terminam com sucesso

## Workflow follow-up

- Arquivar a change após a revisão e a aprovação, movendo-a para `openspec/changes/archive/` e promovendo as especificações para `openspec/specs/`.
- Verificar o resultado arquivado antes de iniciar a próxima change.
