# Spec Delta

## ADDED Requirements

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
