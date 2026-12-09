# Selecao Provedor Voz

## Purpose

Definir a tela de status do provedor de voz, a reprodução segmentada da resposta, os indicadores de latência e o aviso de voz personalizada indisponível, para que o estado do provedor local seja visível na interface e as respostas longas comecem a tocar sem esperar a síntese completa, sem que uma falha do provedor apague a conversa.

## Requirements

### Requirement: Tela de status do provedor de voz

O sistema SHALL exibir no cabeçalho do console JARVIS, como faixa compacta, o estado do provedor de voz ativo: nome do provedor, modelo carregado e disponibilidade, com o motivo explícito quando indisponível. Quando o fallback está ativo, a faixa SHALL exibir também o motivo do fallback informado pelo backend (`rvc.fallback_reason`), sem mudança de layout. A faixa SHALL consultar o `GET /health` ao carregar e SHALL oferecer atualização manual, sem polling automático.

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

#### Scenario: Fallback ativo exibe o motivo

- **WHEN** a página carrega e o backend responde com o provedor local ativo como fallback, com `fallback_reason` preenchido
- **THEN** a faixa de status exibe o nome do provedor local, o nome do modelo e o motivo do fallback

#### Scenario: Provedor principal ativo não exibe motivo de fallback

- **WHEN** a página carrega e o backend responde com o provedor principal ativo e `fallback_reason` ausente
- **THEN** a faixa de status exibe o nome do provedor e o nome do modelo, sem nenhum motivo de fallback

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

### Requirement: Reprodução segmentada da resposta

O sistema SHALL dividir a resposta do LLM em trechos por frase no navegador e SHALL sintetizar e reproduzir cada trecho em sequência, começando a reprodução do primeiro trecho assim que ele fica pronto, sem esperar a síntese da resposta inteira. A divisão SHALL respeitar fronteiras de frase e SHALL NOT cortar uma frase no meio, exceto uma frase única maior que o limite, que é dividida na fronteira de palavra.

#### Scenario: Resposta longa começa a tocar antes da síntese completa

- **WHEN** o LLM responde com um texto longo
- **THEN** o primeiro trecho da resposta é reproduzido antes da síntese dos trechos seguintes

#### Scenario: Trechos são reproduzidos em ordem

- **WHEN** uma resposta é dividida em vários trechos
- **THEN** os trechos são reproduzidos na ordem do texto, um após o outro

#### Scenario: Frase única longa é dividida sem cortar palavras

- **WHEN** uma resposta contém uma frase maior que o limite de caracteres
- **THEN** a frase é dividida na fronteira de palavra mais próxima do limite

### Requirement: Indicadores de latência por trecho

O sistema SHALL exibir, para cada trecho reproduzido, o tempo de síntese medido no navegador e, quando o backend informar, a duração da conversão RVC. Os valores SHALL ser medidos, nunca estimados ou inventados.

#### Scenario: Trecho convertido exibe as duas latências

- **WHEN** um trecho é reproduzido com conversão RVC
- **THEN** a interface mostra o tempo de síntese medido e a duração RVC informada pelo backend

#### Scenario: Trecho sem conversão exibe só a síntese

- **WHEN** um trecho é reproduzido sem conversão RVC
- **THEN** a interface mostra só o tempo de síntese medido

### Requirement: Aviso de voz personalizada indisponível sem apagar a conversa

O sistema SHALL exibir um aviso explícito quando o áudio da resposta voltar com a voz padrão porque o provedor está indisponível e SHALL manter a conversa e o histórico intactos, reproduzindo o áudio original normalmente.

#### Scenario: Provedor indisponível durante a conversa

- **WHEN** o LLM responde e o provedor de voz está indisponível
- **THEN** o sistema reproduz o áudio original, exibe o aviso de voz personalizada indisponível e mantém a resposta em texto e o histórico visíveis

#### Scenario: Falha de síntese de um trecho não apaga as mensagens

- **WHEN** a síntese de um trecho da resposta falha
- **THEN** o sistema exibe o aviso de voz indisponível e mantém todas as mensagens da conversa visíveis
