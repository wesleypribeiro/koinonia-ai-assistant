# Spec Delta

## Purpose

Definir a conversa por texto com o modelo de linguagem, com personalidade configurável por system prompt e histórico durante a sessão, como núcleo sobre o qual a conversa por voz será construída.

## ADDED Requirements

## IN SCOPE

- Envio de mensagem de texto e recebimento de resposta do LLM
- System prompt configurável sem mudar código
- Histórico da conversa durante a sessão, no frontend
- Tratamento de erro do LLM sem perda do histórico

## OUT OF SCOPE

- Reconhecimento de fala e síntese de fala (capabilities próprias desta change)
- Conversão RVC e seleção de provedor
- Memória de longo prazo, banco de dados e autenticação
- Interface JARVIS, esfera animada e modo tela cheia

### Requirement: Conversa por texto com resposta do LLM

O sistema SHALL permitir que o usuário envie uma mensagem de texto e SHALL exibir a resposta gerada pelo LLM, com a chave de API usada exclusivamente no backend.

#### Scenario: Usuário envia mensagem de texto e recebe resposta

- **WHEN** o usuário envia uma mensagem de texto
- **THEN** o sistema exibe a resposta gerada pelo LLM na conversa

### Requirement: Personalidade configurável por system prompt

O sistema SHALL aplicar um system prompt configurável, sem que a troca de personalidade exija mudança no código de conversa, e SHALL usar esse system prompt em todas as respostas da sessão.

#### Scenario: Personalidade alterada por configuração

- **WHEN** o system prompt é alterado na configuração e uma nova mensagem é enviada
- **THEN** a resposta do LLM segue a nova personalidade definida

### Requirement: Histórico da conversa durante a sessão

O sistema SHALL manter o histórico de mensagens enviadas e recebidas durante a sessão e SHALL enviá-lo como contexto nas chamadas seguintes ao LLM.

#### Scenario: Resposta usa o contexto da conversa

- **WHEN** o usuário envia uma segunda mensagem referindo-se a algo dito antes na mesma sessão
- **THEN** a resposta do LLM leva em conta o histórico da sessão

#### Scenario: Histórico é limpo ao encerrar a sessão

- **WHEN** a página é recarregada ou a sessão é encerrada
- **THEN** o histórico da conversa não está mais disponível

### Requirement: Erro do LLM não apaga o histórico

O sistema SHALL exibir um erro explícito quando o LLM estiver indisponível ou falhar, SHALL manter a mensagem do usuário e o histórico da sessão, e SHALL permitir uma nova tentativa.

#### Scenario: LLM indisponível durante a conversa

- **WHEN** o LLM falha ao responder uma mensagem
- **THEN** o sistema exibe o erro, mantém a mensagem e o histórico, e permite tentar novamente
