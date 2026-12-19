# Escuta por “Lili” no Android

## Why

No S24 o WebView recusou o processador de áudio gerado por URL blob pela diretiva script-src. O cliente nativo também solicita duas permissões de áudio, mas o APK declara apenas uma.

## What Changes

- Carregar o processador local pela mesma origem e preservar a política de segurança.
- Completar a declaração de áudio do Android. Manter o consentimento do usuário, explicar a recusa, permitir nova tentativa e liberar o microfone ao cancelar.
- Verificar os três modelos, a ativação em primeiro plano e a conversa no APK.

## Capabilities

### New Capabilities

- `escuta-android` — inicialização segura e recuperação da escuta no WebView.

### Modified Capabilities

Nenhuma spec arquivada muda. Esta correção complementa a tarefa 5.3 de versoes-fedora-android.

## Impact

Frontend, manifesto Android, testes e documentação. Sem alteração no backend, treinamento, segundo plano ou permissões via ADB. Wesley autorizou a implementação após a proposta em 19/12/2026.
