# Spec Delta

## Purpose

Definir o reconhecimento de fala do usuário, transformando áudio falado em texto em português brasileiro para que a transcrição possa ser enviada como mensagem à conversa.

## ADDED Requirements

## IN SCOPE

- Gravação de áudio no navegador
- Envio do áudio ao backend e transcrição
- Uso da transcrição como mensagem da conversa
- Validação do arquivo de áudio e erro explícito

## OUT OF SCOPE

- Síntese de fala e conversão RVC
- Transcrição em tempo real com streaming
- Armazenamento de gravações após a transcrição

### Requirement: Transcrição de áudio falado em português brasileiro

O sistema SHALL transcrever o áudio falado pelo usuário para texto em português brasileiro e SHALL exibir a transcrição antes ou ao enviá-la como mensagem.

#### Scenario: Usuário fala e a transcrição vira mensagem

- **WHEN** o usuário grava um áudio falando em português brasileiro
- **THEN** o sistema exibe a transcrição e a envia como mensagem à conversa

### Requirement: Validação do arquivo de áudio

O sistema SHALL validar o arquivo de áudio recebido no backend e SHALL rejeitar arquivos inválidos ou em formato não suportado com erro explícito, sem enviá-los ao provedor de transcrição.

#### Scenario: Áudio inválido é rejeitado

- **WHEN** um arquivo de áudio inválido é enviado para transcrição
- **THEN** o sistema responde com erro de validação e não envia a mensagem à conversa

### Requirement: Erro de transcrição não envia mensagem vazia

O sistema SHALL exibir um erro explícito quando a transcrição falhar e SHALL NOT enviar uma mensagem vazia ou parcial ao LLM nesse caso.

#### Scenario: Provedor de transcrição indisponível

- **WHEN** a transcrição falha por indisponibilidade do provedor
- **THEN** o sistema exibe o erro e nenhuma mensagem é enviada à conversa
