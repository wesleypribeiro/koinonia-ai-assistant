# Koinonia AI Assistant — Contexto do Projeto

> Documento de contexto do OpenSpec. Fonte de verdade para criação, aplicação e arquivamento de changes. Especificações e documentação em português brasileiro.

## Visão

Assistente pessoal de inteligência artificial com voz personalizada, treinada com um modelo RVC no Applio. O objetivo inicial é produzir um Reels para as redes sociais da Koinonia Dev, demonstrando capacidades de desenvolvimento de software e inteligência artificial de forma criativa, divertida e visualmente impressionante.

Nome provisório do projeto: **Koinonia AI Assistant**.

A persona da assistente é **Lili AI** (avatar 3D da Lili, título da página e do console, saudação padrão do `SYSTEM_PROMPT`) — o nome do projeto e do repositório continua `koinonia-ai-assistant`. O modelo 3D é gerado externamente (Avaturn, plano Basic gratuito) e nunca entra no repo público, assim como as fotos da Lili.

A primeira capacidade de ação da assistente é a lista local de tarefas (change `lista-local-tarefas`, aprovada por Wesley em 2026-12-17): criar, listar, concluir e apagar tarefas por voz e texto, com tool calling no backend e a lista num arquivo JSON local fora do Git. Calendário externo e automação residencial continuam fora do escopo, por decisão dele; o disparo falado do lembrete ficou para uma fase seguinte.

Versões instaláveis e ativação por voz são o assunto da change `versoes-fedora-android` (proposta em elaboração em 2026-12-10): uma versão Fedora (desktop) e uma versão Android (celular), com a palavra "Lili" detectada no dispositivo para ativar a assistente, como a Alexa. O backend (RVC/Applio/Colab) continua no Fedora/Colab — o celular é só cliente.

## Stack tecnológica

- **Frontend:** Next.js, React, TypeScript, Tailwind CSS, Motion (Framer Motion)
- **Backend:** Python, FastAPI
- **IA / voz:** OpenAI API, Edge TTS, Applio RVC
- **Validação e testes:** Zod, Vitest, React Testing Library, Pytest

## Arquitetura de voz (resumo)

- Strategy Pattern para abstrair provedores de conversão de voz:
  - `LocalRVCProvider`
  - `ColabRVCProvider`
- O provedor local SHALL funcionar independentemente do Colab.
- O provedor Colab é experimental até que seja validada uma forma de integração compatível com os termos de utilização da plataforma. Não utilizar mecanismos para contornar restrições do serviço.
- Não utilizar Modal, RunPod ou outros serviços externos de GPU.
- Não iniciar um novo processo Python a cada conversão. O motor de inferência SHALL permanecer ativo durante a sessão, com modelos pré-carregados em memória.

## Benchmarks já realizados (não inventar novos)

Mesmo modelo RVC e áudio de aproximadamente cinco segundos. Resultados obtidos repetindo o mesmo áudio; deverão ser validados com entradas diferentes.

Processamento local no Fedora:

- Dispositivo: CPU.
- Threads: 4.
- Primeira conversão: 18,34 segundos.
- Média aquecida: 5,40 segundos.

Processamento no Google Colab:

- GPU: NVIDIA T4.
- Primeira conversão: 8,01 segundos.
- Média aquecida: 0,34 segundo.

A otimização foi realizada mantendo o processo Python ativo e os modelos carregados na memória, desativando temporariamente a limpeza automática dos modelos entre conversões.

## Convenções de desenvolvimento

- Seguir rigorosamente SDD com OpenSpec: nenhuma implementação antes da aprovação da especificação correspondente.
- Escrever especificações e documentação em português brasileiro.
- Arquitetura modular, princípios SOLID e separação de responsabilidades.
- Criar testes automatizados e critérios objetivos de aceitação.
- Evitar overengineering.
- Utilizar mocks para testes que dependam de serviços externos.
- Não inventar resultados de benchmarks.

## Segurança (regras inegociáveis)

- Utilizar exclusivamente modelos de voz autorizados.
- Não disponibilizar os modelos publicamente.
- Não versionar arquivos de voz, credenciais ou gravações pessoais.
- Manter as chaves de API exclusivamente no backend.
- Validar os parâmetros de entrada e os arquivos de áudio.
- Não modificar permanentemente a instalação existente do Applio.

## Escopo excluído do MVP

- Autenticação.
- Banco de dados.
- Memória de longo prazo.
- Automação residencial.
- Integrações com calendários ou e-mails.
- Hospedagem de produção.

(O "Aplicativo mobile" saiu desta lista com a change `versoes-fedora-android`, que cria a versão Android. A lista local de tarefas da change `lista-local-tarefas` é um arquivo local, não um banco de dados; automação residencial e integrações com calendários ou e-mails seguem excluídas, por decisão de Wesley em 2026-12-17.)

## Testes

- Frontend: Vitest + React Testing Library.
- Backend: Pytest.
- Cada change SHALL incluir testes para o comportamento que introduz e critérios de verificação observáveis em `tasks.md`.
