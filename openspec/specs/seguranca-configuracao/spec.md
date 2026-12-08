# Seguranca Configuracao

## Purpose

Estabelecer a base de segurança e configuração do projeto, mantendo segredos fora do versionamento e restritos ao backend, para que as integrações futuras com OpenAI, Edge TTS e RVC não exponham credenciais ou modelos de voz.

## Requirements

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

### Requirement: Backend lê o arquivo `.env` de `apps/api`

O backend SHALL carregar as variáveis do arquivo `.env` de `apps/api` na inicialização, antes de validar as variáveis obrigatórias, usando `load_dotenv` com `override=False`. Variáveis já presentes no ambiente do terminal SHALL ter precedência sobre o arquivo, e a ausência do arquivo SHALL NOT ser erro.

#### Scenario: Backend sobe com variáveis somente no `.env`

- **WHEN** o desenvolvedor inicia o backend a partir de `apps/api` com o `APP_ENV` definido somente no `.env` e ausente no ambiente do terminal
- **THEN** o backend inicia normalmente, com a variável carregada do arquivo

#### Scenario: Ambiente do terminal tem precedência sobre o `.env`

- **WHEN** uma variável está definida tanto no ambiente do terminal quanto no `.env` com valores diferentes
- **THEN** o backend usa o valor do ambiente do terminal

#### Scenario: Ausência do `.env` não é erro

- **WHEN** o desenvolvedor inicia o backend sem nenhum arquivo `.env` em `apps/api`
- **THEN** o backend valida somente o ambiente do terminal e continua falhando de forma explícita quando falta uma variável obrigatória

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
