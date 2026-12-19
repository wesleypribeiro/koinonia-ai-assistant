# Lista de Tarefas Local

## Purpose

A assistente mantém uma lista local de tarefas/lembretes, comandada por voz e texto pelo fluxo de conversa existente. A lista vive num arquivo local no computador do backend, fora do repositório público, sem conta externa, sem calendário e sem automação residencial.

## ADDED Requirements

### Requirement: Criar tarefa por comando

O sistema SHALL criar uma tarefa na lista local quando o usuário pedir por voz ou texto (ex.: "adiciona comprar leite", "me lembra do dentista amanhã às 14h"), com título e vencimento opcional, e SHALL confirmar falando o que foi criado.

#### Scenario: Criar tarefa sem vencimento

- **WHEN** o usuário diz "Lili, adiciona comprar leite na lista"
- **THEN** uma tarefa pendente "comprar leite", sem vencimento, é gravada na lista local
- **AND** a assistente confirma falando o título criado

#### Scenario: Criar tarefa com vencimento relativo

- **WHEN** o usuário diz "me lembra do dentista amanhã às 14h"
- **THEN** a tarefa é criada com vencimento resolvido para o dia seguinte às 14:00 no fuso da lista
- **AND** a confirmação falada inclui o dia e a hora

#### Scenario: Vencimento inválido não cria tarefa

- **WHEN** o vencimento informado não é uma data/hora válida
- **THEN** nenhuma tarefa é criada
- **AND** a assistente explica o problema falando, sem erro na tela

### Requirement: Listar as tarefas do dia

O sistema SHALL ler as tarefas do dia quando o usuário perguntar (ex.: "quais são minhas tarefas de hoje?"): pendentes com vencimento hoje, pendentes sem vencimento e concluídas hoje, nesta ordem de leitura.

#### Scenario: Lista do dia com tarefas

- **WHEN** o usuário pergunta "quais são minhas tarefas de hoje?"
- **THEN** a assistente lê as pendentes de hoje com os horários, as pendentes sem vencimento e menciona as já concluídas hoje

#### Scenario: Lista do dia vazia

- **WHEN** não há tarefa pendente nem concluída hoje
- **THEN** a assistente responde que não há nada para hoje, sem inventar tarefas

### Requirement: Concluir tarefa por comando

O sistema SHALL marcar uma tarefa como concluída quando o usuário pedir (ex.: "marca o leite como feito"), localizando-a por identificador ou por título único, e SHALL confirmar falando.

#### Scenario: Concluir por título único

- **WHEN** o usuário diz "marca comprar leite como feito" e há uma única tarefa com esse título
- **THEN** a tarefa é marcada como concluída, com a data/hora da conclusão
- **AND** ela deixa de aparecer entre as pendentes

#### Scenario: Título ambíguo ou inexistente

- **WHEN** o título corresponde a mais de uma tarefa, ou a nenhuma
- **THEN** nenhuma tarefa é alterada
- **AND** a assistente pergunta qual é, ou avisa que não achou, falando

### Requirement: Apagar tarefa com confirmação

O sistema SHALL apagar uma tarefa somente depois de confirmar com o usuário na conversa, e SHALL confirmar falando o que foi apagado.

#### Scenario: Apagar após confirmação

- **WHEN** o usuário pede para apagar uma tarefa e confirma o pedido
- **THEN** a tarefa é removida da lista local
- **AND** a assistente confirma falando o título apagado

#### Scenario: Confirmação em outro turno para tarefa futura

- **WHEN** o usuário confirma a exclusão da tarefa específica que a assistente acabou de apresentar
- **THEN** a busca para resolver o título inclui tarefas futuras e a assistente usa a ferramenta de exclusão antes de anunciar sucesso
- **AND** quando há mais de uma candidata, pede esclarecimento e mantém a lista intacta

#### Scenario: Usuário não confirma

- **WHEN** o usuário pede para apagar e depois desiste ou muda de assunto
- **THEN** a tarefa continua na lista

### Requirement: Lista persistida localmente e fora do repositório

A lista SHALL ser persistida num arquivo local configurável (`TASKS_FILE_PATH`), fora do Git, sobrevivendo a reinícios do backend. Arquivo ausente SHALL ser tratado como lista vazia; arquivo corrompido SHALL ser preservado (nunca apagado em silêncio) e o problema registrado em log.

#### Scenario: Lista sobrevive ao reinício do backend

- **WHEN** o backend é reiniciado depois de tarefas criadas
- **THEN** as tarefas continuam na lista, com títulos, vencimentos e estados

#### Scenario: Arquivo corrompido não é destruído

- **WHEN** o arquivo da lista existe mas não é JSON válido
- **THEN** o backend registra o erro em log e responde como lista vazia
- **AND** o arquivo original continua no disco, intacto

### Requirement: Leitura da lista pela interface

O backend SHALL expor `GET /tasks` com a lista atual, somente leitura, nas mesmas origens já liberadas para o restante da API.

#### Scenario: Painel lê a lista atual

- **WHEN** a interface consulta `GET /tasks`
- **THEN** recebe as tarefas com título, vencimento e estado, sem campos internos do armazenamento
