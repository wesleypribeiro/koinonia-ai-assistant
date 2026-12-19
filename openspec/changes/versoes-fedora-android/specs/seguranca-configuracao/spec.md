# Spec Delta

## ADDED Requirements

### Requirement: Escuta contínua sem gravação

O microfone SHALL ficar aberto durante a escuta, mas o sistema SHALL NOT gravar nem armazenar nenhum áudio antes da ativação: o áudio é processado em janelas curtas no dispositivo e descartado em seguida. Só o pedido — o áudio depois da palavra "Lili" — SHALL ir para o backend, pelo fluxo atual (`/transcribe`), e ser descartado como hoje. A regra de não versionar arquivos de voz, credenciais ou gravações pessoais SHALL continuar valendo, e passa a cobrir também o modelo da palavra (`.onnx` do openWakeWord) e qualquer amostra de áudio usada no treino ou no teste da palavra.

#### Scenario: Escuta ligada sem gravação

- **WHEN** a escuta está ligada por uma hora e ninguém disse a palavra
- **THEN** nenhum arquivo de áudio existe no aparelho e nada foi enviado ao backend

#### Scenario: Modelo da palavra não é versionado

- **WHEN** o desenvolvedor roda `git status` com o modelo da palavra na árvore do projeto
- **THEN** o Git ignora o arquivo e ele não aparece como arquivo a versionar

### Requirement: Detecção on-device e permissão de microfone explícita

A detecção da palavra SHALL rodar no dispositivo (on-device), sem enviar áudio para nenhum servidor antes da ativação. O sistema SHALL pedir a permissão de microfone de forma explícita na primeira vez que a escuta é ligada, e SHALL respeitar a revogação: sem a permissão, a escuta SHALL ficar indisponível e a interface SHALL informar isso. Desligar a escuta SHALL liberar o microfone.

#### Scenario: Escuta sem permissão de microfone

- **WHEN** o usuário nega a permissão de microfone e tenta ligar a escuta
- **THEN** a escuta fica indisponível, a interface informa o motivo e a conversa por botão e por texto continua funcionando

## MODIFIED Requirements

### Requirement: Chaves de API exclusivamente no backend

O sistema SHALL manter as chaves de API exclusivamente no backend. Nenhum segredo SHALL ir para o aplicativo empacotado (Fedora ou Android) nem para o frontend web. O endereço do backend (`NEXT_PUBLIC_API_URL`) SHALL ser tratado como configuração pública, não como segredo — ele pode ser editado no app, sem recompilar. O motor de wake word é o openWakeWord, que não exige chave de licença — nenhuma chave de licença de motor SHALL ser embutida no aplicativo (o Porcupine, que exigiria uma `AccessKey` visível no pacote, está fora por decisão aprovada em 2026-12-10).

#### Scenario: Auditoria de segredos no frontend

- **WHEN** é feita uma busca por chaves de API no código do frontend
- **THEN** nenhuma chave real ou variável de segredo é encontrada no frontend

#### Scenario: Aplicativo sem segredos

- **WHEN** o pacote do aplicativo (APK, `.rpm`) é inspecionado
- **THEN** não há chave de API nem credencial nele — só o endereço do backend, como configuração
