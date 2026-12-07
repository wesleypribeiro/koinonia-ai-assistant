# Spec Delta

## Purpose

Estabelecer a base de segurança e configuração do projeto, mantendo segredos fora do versionamento e restritos ao backend, para que as integrações futuras com OpenAI, Edge TTS e RVC não exponham credenciais ou modelos de voz.

## ADDED Requirements

## IN SCOPE

- Configuração por variáveis de ambiente com arquivos de exemplo
- Regras de `.gitignore` para segredos, modelos e gravações
- Validação de entrada na fronteira frontend/backend
- Falha explícita quando falta variável obrigatória no backend

## OUT OF SCOPE

- Integração com OpenAI API, Edge TTS, Applio RVC ou Google Colab
- Autenticação, autorização e banco de dados
- Criptografia de modelos ou gravações além da exclusão do versionamento

### Requirement: Segredos fora do versionamento

O repositório SHALL ignorar, por `.gitignore`, arquivos de ambiente com valores reais, credenciais, modelos RVC (`.pth` e `.index`), arquivos de voz e gravações pessoais.

#### Scenario: Arquivo sensível não entra no Git

- **WHEN** o desenvolvedor cria um arquivo `.env` com um valor real, um modelo `.pth` e uma gravação na árvore do projeto
- **THEN** o Git os ignora e eles não aparecem como arquivos a versionar

### Requirement: Exemplos de ambiente sem valores reais

O repositório SHALL fornecer arquivos `.env.example` para frontend e backend que documentam os nomes das variáveis, sem nenhum valor real ou credencial.

#### Scenario: Desenvolvedor configura o ambiente a partir do exemplo

- **WHEN** o desenvolvedor copia `.env.example` para `.env` e preenche os valores localmente
- **THEN** ele encontra todos os nomes de variáveis necessários documentados e nenhum segredo versionado no exemplo

### Requirement: Chaves de API exclusivamente no backend

O sistema SHALL manter chaves de API exclusivamente no backend; o frontend SHALL NOT conter, exibir ou enviar chaves de API em código, variáveis públicas ou requisições.

#### Scenario: Auditoria de segredos no frontend

- **WHEN** é feita uma busca por chaves de API no código do frontend
- **THEN** nenhuma chave real ou variável de segredo é encontrada no frontend

### Requirement: Backend falha de forma explícita sem variável obrigatória

O backend SHALL validar a presença das variáveis de ambiente obrigatórias na inicialização e SHALL falhar de forma explícita, com mensagem que identifica a variável ausente, sem iniciar parcialmente.

#### Scenario: Variável obrigatória ausente na inicialização

- **WHEN** o desenvolvedor inicia o backend sem uma variável de ambiente obrigatória definida
- **THEN** o backend não inicia e a mensagem de erro identifica a variável ausente

### Requirement: Validação de entrada na fronteira entre frontend e backend

O sistema SHALL validar os dados que cruzam a fronteira entre frontend e backend, com Zod no frontend e validação de esquemas no backend, rejeitando entradas inválidas com erro explícito.

#### Scenario: Entrada inválida é rejeitada

- **WHEN** uma requisição com dados inválidos chega ao backend
- **THEN** o backend responde com erro de validação e não processa a entrada
