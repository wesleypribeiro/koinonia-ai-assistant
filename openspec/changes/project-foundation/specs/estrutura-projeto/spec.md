# Spec Delta

## Purpose

Define a estrutura inicial do repositório Koinonia AI Assistant, com separação entre frontend e backend e documentação de fundação, para que as próximas changes construam sobre uma base comum e verificável.

## ADDED Requirements

## IN SCOPE

- Estrutura de pastas `apps/web` e `apps/api`
- Arquivos de configuração de ambiente com exemplos sem segredos
- Documentação mínima de fundação (`README.md` e `ARCHITECTURE.md`)
- Endpoint de saúde do backend

## OUT OF SCOPE

- Conversa por voz ou texto, STT, LLM, TTS e RVC
- Interface JARVIS, esfera animada, histórico e modo tela cheia
- Autenticação, banco de dados, memória de longo prazo, app mobile, automação residencial, integrações de calendário/e-mail e hospedagem de produção

### Requirement: Estrutura de monorepo com frontend e backend separados

O repositório SHALL ter `apps/web` para o frontend Next.js e `apps/api` para o backend FastAPI, sem código de produto fora dessas pastas, exceto documentação e configuração na raiz.

#### Scenario: Desenvolvedor explora o repositório após o clone

- **WHEN** o desenvolvedor lista as pastas de primeiro nível do repositório
- **THEN** ele encontra `apps/web` e `apps/api` como pastas distintas, cada uma com seu próprio manifesto de dependências

### Requirement: Frontend Next.js com TypeScript e Tailwind CSS

O frontend SHALL ser um projeto Next.js com App Router, TypeScript em modo estrito e Tailwind CSS configurado, capaz de iniciar em modo de desenvolvimento e de produzir um build.

#### Scenario: Frontend inicia e compila

- **WHEN** o desenvolvedor executa o comando documentado de desenvolvimento do frontend
- **THEN** a aplicação inicia sem erro e o comando de build termina com sucesso

### Requirement: Backend FastAPI com endpoint de saúde

O backend SHALL ser um serviço FastAPI com separação entre rotas, serviços e configuração, e SHALL expor `GET /health` retornando o estado do serviço.

#### Scenario: Backend responde ao endpoint de saúde

- **WHEN** o desenvolvedor inicia o backend e chama `GET /health`
- **THEN** o serviço responde com HTTP 200 e um corpo que indica que está saudável

### Requirement: Documentação de fundação reproduzível

O repositório SHALL conter `README.md` com pré-requisitos, comandos de instalação, desenvolvimento, verificação e testes, e `ARCHITECTURE.md` com o diagrama de pastas e a fronteira entre frontend e backend.

#### Scenario: Novo desenvolvedor segue o README

- **WHEN** um novo desenvolvedor segue apenas os passos do `README.md`
- **THEN** ele consegue instalar, iniciar e verificar frontend e backend sem instruções adicionais fora do repositório
