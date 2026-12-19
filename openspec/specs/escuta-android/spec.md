# escuta-android Specification

## Purpose
Permitir escuta local por palavra de ativação no Android com consentimento e controle do microfone.

## Requirements

### Requirement: Inicialização segura
O app SHALL carregar os três modelos e o processador pela origem local sem ampliar a política de scripts.

#### Scenario: Escuta autorizada
- **WHEN** o usuário liga a escuta no APK e permite o microfone
- **THEN** o processador recebe quadros e a detecção de “Lili” inicia a gravação do pedido sem transmitir áudio anterior

#### Scenario: Pedido concluído
- **WHEN** o usuário encerra a gravação após a ativação com o backend disponível
- **THEN** o app transcreve o pedido e apresenta a resposta em texto e voz

### Requirement: Controle da captura
O app SHALL respeitar a permissão do sistema e interromper a captura mesmo durante a inicialização.

#### Scenario: Recusa e recuperação
- **WHEN** o acesso é recusado
- **THEN** o app explica como verificar a permissão, mantém a escuta desligada e permite nova tentativa após autorização

#### Scenario: Cancelamento ou falha
- **WHEN** a inicialização falha ou o usuário desliga a escuta antes de ela terminar
- **THEN** as trilhas abertas são liberadas e nenhuma gravação é iniciada pela tentativa cancelada
