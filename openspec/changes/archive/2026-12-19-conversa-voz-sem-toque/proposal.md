# Conversa por voz sem toque

## Why

O pedido após “Lili” ainda exige o botão de parada. O serviço Android não recebe o estado da escuta e falhas diferentes de transcrição chegam como HTTP 503.

## What Changes

- Encerrar por silêncio apenas pedidos iniciados por “Lili”, preservando gravação manual e descarte sem fala.
- Sincronizar a captura com o serviço nativo e encerrar a escuta ao desligar.
- Classificar falhas de transcrição sem revelar informações do provedor e limitar novas tentativas em falhas transitórias.

## Capabilities

### New Capabilities

- `conversa-sem-toque` — fim automático de pedido, escuta nativa e falhas recuperáveis.

### Modified Capabilities

Nenhuma alteração no contrato de sucesso da API ou no fluxo manual.

## Impact

Frontend web/Tauri, serviço de transcrição e documentação. A sessão Colab permanece manual. Wesley solicitou a execução da sequência em 19/12/2026.
