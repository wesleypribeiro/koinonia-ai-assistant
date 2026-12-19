# Ativação por voz

## Purpose

Definir a ativação por voz da assistente: a palavra "Lili" detectada no dispositivo (on-device), os estados de escuta, a ativação do fluxo de conversa por voz existente e o desligamento total — sem gravação e sem envio de áudio antes da ativação, e sem mudar o backend.

## ADDED Requirements

### Requirement: Detecção da palavra "Lili" no dispositivo

O sistema SHALL detectar a palavra "Lili" no dispositivo (on-device), com o microfone aberto, sem enviar áudio para nenhum servidor antes da ativação. O modelo da palavra SHALL ser um arquivo local (`.onnx` do openWakeWord, ou o equivalente do motor escolhido), em caminho configurável e nunca versionado. A detecção SHALL rodar em janelas curtas de áudio (16 kHz, mono) e descartar cada janela após o uso.

#### Scenario: Palavra detectada com o app aberto

- **WHEN** a escuta está ligada, o app está aberto e o usuário diz "Lili, ..."
- **THEN** a assistente ativa e começa a captar o pedido, sem que nenhum áudio anterior à palavra tenha sido enviado

#### Scenario: Rejeição de pontuações isoladas

- **WHEN** a palavra ainda não foi confirmada por quatro pontuações consecutivas de 80 ms no limiar configurado ou acima dele (padrão 0,90)
- **THEN** a escuta permanece local, sem iniciar o gravador nem enviar áudio
- **AND** uma pontuação abaixo do limiar, uma pausa ou o desligamento zera a sequência

#### Scenario: Nenhum áudio sai do aparelho antes da ativação

- **WHEN** a escuta está ligada e ninguém disse a palavra
- **THEN** nenhum áudio é gravado, enviado ou armazenado — o microfone só alimenta o detector local

### Requirement: Estados de escuta visíveis em texto

O sistema SHALL ter os estados de escuta `ouvindo` (escutando a palavra) | `ativada` (palavra detectada, captando o pedido) | `conversando` (o fluxo atual: ouvindo, processando, falando) | `inativa` (escuta desligada), e SHALL mostrar sempre, em texto, o estado atual ("Ouvindo por 'Lili...'", "Ouvindo você...", "Escuta desligada"). O estado SHALL NOT ser informado só por cor ou por animação.

#### Scenario: Estado da escuta sempre visível

- **WHEN** a escuta está ligada e ninguém falou
- **THEN** a interface mostra em texto que está ouvindo por "Lili..."

#### Scenario: Estado da escuta após a ativação

- **WHEN** a palavra é detectada
- **THEN** a interface mostra em texto que está ouvindo o pedido

### Requirement: A ativação dispara o fluxo de voz existente

Ao detectar "Lili", o sistema SHALL iniciar a mesma gravação por voz que o botão "Gravar áudio" inicia, com o mesmo fim (silêncio ou o botão de parar) e o mesmo envio para o `/transcribe`, seguindo o fluxo atual (transcrever → responder → sintetizar → tocar por trechos, com o texto sincronizado). Se nada for dito em ~8 s após a ativação, o sistema SHALL voltar para o estado `ouvindo` sem chamar o backend. O backend SHALL NOT mudar: nenhum endpoint novo, nenhum cabeçalho novo, nenhum parâmetro novo.

#### Scenario: Pedido após a ativação segue o fluxo normal

- **WHEN** o usuário diz "Lili, que horas são?" e a assistente responde
- **THEN** a resposta chega com voz e texto sincronizados, como no fluxo por botão

#### Scenario: Silêncio após a ativação volta para a escuta

- **WHEN** a palavra é detectada e nada é dito em ~8 s
- **THEN** a escuta volta a ouvir por "Lili..." sem chamar o backend

### Requirement: Detecção pausada enquanto a assistente fala

O sistema SHALL pausar a detecção da palavra enquanto a assistente está falando (estado `speaking`) e enquanto já há uma conversa em andamento. A detecção SHALL voltar sozinha quando a resposta terminar.

#### Scenario: A voz da assistente não reativa a escuta

- **WHEN** a assistente está falando a resposta (e diz o próprio nome, "Lili")
- **THEN** a escuta não ativa — a detecção está pausada até a resposta terminar

#### Scenario: Retomada sem repetir a palavra anterior
- **WHEN** a conversa termina ou um pedido sem voz é descartado
- **THEN** a detecção exige uma nova janela de áudio, sem usar quadros ou inferências anteriores à pausa

### Requirement: Desligamento total da escuta

O sistema SHALL ter um botão que liga e desliga a escuta. Desligada, o sistema SHALL liberar o microfone (parar o `getUserMedia`) e SHALL NOT detectar nada. A escuta desligada SHALL ser o estado visível ("Escuta desligada") e a conversa por botão e por texto SHALL continuar funcionando.

#### Scenario: Escuta desligada libera o microfone

- **WHEN** o usuário desliga a escuta
- **THEN** o microfone é liberado, nada é detectado e a conversa por botão continua funcionando

### Requirement: Motor de wake word intercambiável

O sistema SHALL isolar o motor de wake word atrás de uma interface (`WakeWordEngine`: iniciar, parar, ouvir, evento de detecção), de modo que trocar o motor (openWakeWord ou Sherpa-ONNX, plano B) SHALL NOT exigir reescrever a escuta nem o fluxo de conversa. O motor inicial SHALL ser o openWakeWord, com o modelo da palavra "Lili" treinado a partir de 50 gravações da palavra com a voz do Wesley no microfone e no cômodo reais, mais os negativos dos sons da casa (vozes sintéticas em pt-BR só como complemento).

#### Scenario: Troca de motor sem reescrever a escuta

- **WHEN** o motor é trocado por outro que implementa a mesma interface
- **THEN** a escuta e o fluxo de conversa continuam iguais, só muda a implementação do motor

### Requirement: Escuta em segundo plano só com o app nativo

O sistema SHALL oferecer a escuta com o app fechado ou em segundo plano ("sempre ouvindo") somente nas versões empacotadas (Fedora na bandeja, Android com serviço em primeiro plano e notificação persistente). Na versão web no navegador (aba ou PWA), a escuta SHALL funcionar somente com o app aberto e visível — com o app fechado, a escuta SHALL estar indisponível, e a interface SHALL informar isso.

#### Scenario: Escuta com o app aberto no navegador

- **WHEN** a escuta está ligada e o app está aberto no navegador
- **THEN** dizer "Lili, ..." ativa a assistente

#### Scenario: Escuta indisponível com o app fechado no navegador

- **WHEN** o app está fechado no navegador
- **THEN** a escuta não funciona — o navegador não sustenta microfone em segundo plano — e a interface informa isso quando o app reabre
