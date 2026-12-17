# Conversacao — delta lista-local-tarefas

## ADDED Requirements

### Requirement: Ferramentas executadas durante a conversa

Durante a conversa por voz ou texto, o modelo SHALL poder pedir a execução de ferramentas do backend (nesta change, as da lista local de tarefas), e o backend SHALL executar cada pedido, devolver o resultado ao modelo e só então produzir a resposta falada. O laço de ferramentas SHALL ter um limite de rodadas por resposta, para nunca gastar chamadas sem fim.

#### Scenario: Comando executa ferramenta e responde falando

- **WHEN** o usuário diz "Lili, adiciona comprar leite na lista"
- **THEN** o backend executa a criação da tarefa antes de responder
- **AND** a resposta falada confirma a ação executada, pelo fluxo de síntese existente

#### Scenario: Conversa comum não executa ferramenta

- **WHEN** o usuário faz uma pergunta comum, sem pedir ação
- **THEN** nenhuma ferramenta é executada e a resposta segue o fluxo atual

#### Scenario: Erro de ferramenta é explicado, não quebra a conversa

- **WHEN** uma ferramenta falha (argumento inválido, tarefa não encontrada, título ambíguo)
- **THEN** o erro volta para o modelo, que explica o problema na resposta falada
- **AND** o histórico da conversa é preservado, sem erro na tela

#### Scenario: Limite de rodadas de ferramentas

- **WHEN** o modelo pede ferramentas repetidamente sem concluir a resposta
- **THEN** o backend para de executar após o limite de rodadas e responde com o que tiver, sem laço infinito

### Requirement: Data e hora atuais no contexto da conversa

A cada chamada, o backend SHALL informar ao modelo a data e a hora atuais no fuso configurado (`TASKS_TIMEZONE`, padrão `America/Sao_Paulo`), para pedidos relativos ("hoje", "amanhã às 9h", "daqui a uma hora") serem resolvidos corretamente.

#### Scenario: Pedido relativo resolvido com a data de hoje

- **WHEN** o usuário diz "me lembra disso amanhã de manhã"
- **THEN** o vencimento criado cai no dia seguinte à data atual informada ao modelo, no fuso configurado

### Requirement: Ações executadas na resposta do chat

A resposta do `POST /chat` SHALL incluir as ações executadas naquela resposta (ferramenta e resumo), além do texto, para a interface poder reagir. Clientes que ignoram o campo SHALL continuar funcionando como hoje.

#### Scenario: Resposta com ação informa o que foi feito

- **WHEN** uma resposta do `/chat` executou a criação de uma tarefa
- **THEN** a resposta traz o texto falado e a ação executada, com a ferramenta e um resumo legível

#### Scenario: Resposta sem ação mantém o contrato

- **WHEN** nenhuma ferramenta foi executada
- **THEN** a resposta traz o texto como hoje, sem ações (campo vazio ou ausente)
