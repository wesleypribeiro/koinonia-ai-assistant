# Selecao Provedor Voz

## Purpose

Definir a tela de status do provedor de voz, a reprodução segmentada da resposta, os indicadores de latência e o aviso de voz personalizada indisponível, para que o estado do provedor local seja visível na interface e as respostas longas comecem a tocar sem esperar a síntese completa, sem que uma falha do provedor apague a conversa.

## Requirements

### Requirement: Tela de status do provedor de voz

O sistema SHALL exibir no cabeçalho do console JARVIS, como faixa compacta, o estado do provedor de voz local: nome do provedor, modelo carregado e disponibilidade, com o motivo explícito quando indisponível. A faixa SHALL consultar o `GET /health` ao carregar e SHALL oferecer atualização manual, sem polling automático.

#### Scenario: Provedor disponível com modelo carregado

- **WHEN** a página carrega e o backend responde com o provedor disponível e o modelo carregado
- **THEN** a faixa de status exibe o nome do provedor, o nome do modelo e a disponibilidade

#### Scenario: Provedor indisponível com motivo explícito

- **WHEN** a página carrega e o backend responde com o provedor indisponível
- **THEN** a faixa de status exibe o motivo da indisponibilidade informado pelo backend

#### Scenario: Backend fora do ar

- **WHEN** a página carrega e o backend não responde
- **THEN** a faixa de status exibe que o backend está indisponível, sem quebrar a página

#### Scenario: Atualização manual do status

- **WHEN** o usuário aciona a atualização manual na faixa de status
- **THEN** o sistema refaz a consulta ao `GET /health` e exibe o estado atualizado

### Requirement: Texto da resposta sincronizado com o áudio

O sistema SHALL revelar o texto de cada trecho da resposta no histórico no momento em que o áudio do trecho começa a tocar, em vez de exibir a resposta inteira quando o `/chat` retorna. Se a síntese ou a reprodução de um trecho falhar, o sistema SHALL revelar o texto restante da resposta mesmo assim e SHALL exibir o aviso de voz indisponível, sem apagar a conversa. O texto revelado progressivamente SHALL NOT ser anunciado fragmento a fragmento por leitor de tela: o progresso da fala é anunciado pela linha de estado (`role="status"`) e o texto completo fica disponível no DOM para leitura.

#### Scenario: Texto de cada trecho aparece junto com o áudio

- **WHEN** a resposta é dividida em trechos e o áudio do primeiro trecho começa a tocar
- **THEN** somente o texto do primeiro trecho está visível no histórico; os trechos seguintes aparecem quando o áudio de cada um começa a tocar

#### Scenario: Falha de áudio revela o texto restante

- **WHEN** a síntese ou a reprodução de um trecho falha
- **THEN** o texto restante da resposta é revelado no histórico e o aviso de voz indisponível é exibido

#### Scenario: Resposta completa fica no histórico

- **WHEN** a reprodução termina, com ou sem falha de áudio
- **THEN** o texto completo da resposta está visível no histórico e é enviado como contexto na próxima mensagem
