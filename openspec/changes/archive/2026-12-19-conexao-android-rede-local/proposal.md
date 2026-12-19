# Conexão da Lili ao Fedora pelo Android

## Why

No S24, Atualizar usou localhost sem endereço salvo. Com o IP correto, o WebView registrou ERR_LOCAL_NETWORK_PERMISSION_MISSING e o Android registrou a rejeição antes de o Uvicorn receber o pedido.

## What Changes

- Validar a recuperação no APK atual antes de alterar o app.
- Orientar a configuração do Fedora no Android e confirmar o destino efetivo após salvar e reabrir.
- Explicar como verificar o acesso à rede local quando a consulta falhar, sem atribuir uma causa específica a todo erro de rede.

## Capabilities

### New Capabilities

- `diagnostico-conexao-android` — configuração e recuperação de acesso na mesma Wi-Fi.

### Modified Capabilities

Nenhuma spec arquivada muda. A proposta complementa a verificação 5.3 de versoes-fedora-android, ainda aberta.

## Impact

Interface de configuração e status, testes e guia do Android. Sem alteração de endpoints, CORS, firewall, SDK alvo ou permissões automáticas.
