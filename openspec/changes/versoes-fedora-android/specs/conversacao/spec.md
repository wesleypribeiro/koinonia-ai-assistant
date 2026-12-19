# Spec Delta

## MODIFIED Requirements

### Requirement: Conversa por texto com resposta do LLM

O sistema SHALL manter a conversa por texto com resposta do LLM como hoje. A conversa SHALL poder começar também pela ativação por voz (spec `ativacao-por-voz`): ao detectar "Lili", o pedido falado segue o fluxo de voz atual (transcrever → responder → sintetizar), com o texto da resposta revelado conforme o áudio toca, como no fluxo por botão. O áudio anterior à ativação SHALL NOT ser enviado ao backend.

#### Scenario: Usuário envia mensagem de texto e recebe resposta

- **WHEN** o usuário envia uma mensagem de texto
- **THEN** o sistema exibe a resposta gerada pelo LLM na conversa

#### Scenario: Conversa começa pela palavra "Lili"

- **WHEN** o usuário diz "Lili, ..." e a assistente responde
- **THEN** a resposta chega com voz e texto sincronizados, como no fluxo por botão

#### Scenario: Áudio anterior à ativação não é enviado

- **WHEN** a escuta está ligada e ninguém disse a palavra
- **THEN** nenhum áudio é enviado ao backend — só o pedido, depois da ativação

### Requirement: Histórico da conversa durante a sessão

O sistema SHALL manter o histórico da conversa durante a sessão, em memória no frontend, como hoje. O histórico SHALL continuar só na sessão de cada aparelho — a conversa iniciada por ativação por voz no celular SHALL NOT aparecer no Fedora, e vice-versa. Fechar ou recarregar a página SHALL apagar o histórico, como hoje.

#### Scenario: Histórico é limpo ao encerrar a sessão

- **WHEN** a página é recarregada ou a sessão é encerrada
- **THEN** o histórico da conversa não está mais disponível

#### Scenario: Resposta usa o contexto da conversa

- **WHEN** o usuário envia uma segunda mensagem referindo-se a algo dito antes na mesma sessão
- **THEN** a resposta do LLM leva em conta o histórico da sessão

#### Scenario: Histórico só na sessão do aparelho

- **WHEN** a conversa acontece por ativação por voz no celular
- **THEN** o histórico aparece na sessão do celular e não no Fedora
