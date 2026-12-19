# diagnostico-conexao-android Specification

## Purpose
Permitir que o usuário identifique o destino da Lili no Android e recupere a conexão com o Fedora pela Wi-Fi.

## Requirements

### Requirement: Destino efetivo no Android
O app SHALL orientar o uso do endereço do Fedora e confirmar somente configurações gravadas e relidas com sucesso.

#### Scenario: Padrão aponta para o próprio aparelho
- **WHEN** o endereço efetivo no Android é localhost ou um IP de loopback
- **THEN** a interface explica que esse destino é o celular e indica onde configurar o IP do Fedora

#### Scenario: Endereço salvo
- **WHEN** o usuário salva uma URL válida do Fedora e reabre o app com os dados preservados
- **THEN** a consulta inicial e Atualizar usam a URL salva seguida de /health, sem nova digitação

#### Scenario: Falha de armazenamento
- **WHEN** a gravação ou a confirmação do endereço falha
- **THEN** a interface informa que não confirmou a alteração e não exibe sucesso

### Requirement: Recuperação da consulta de saúde
A Lili SHALL permitir nova tentativa sem apagar o endereço nem modificar permissões automaticamente.

#### Scenario: Falha de rede sem causa específica disponível
- **WHEN** a consulta ao Fedora falha sem resposta HTTP no Android
- **THEN** o app orienta conferir Wi-Fi, servidor e acesso à rede local, sem afirmar que houve recusa de permissão

#### Scenario: Acesso restabelecido
- **WHEN** o Fedora está acessível, o sistema permite a conexão e o usuário toca em Atualizar
- **THEN** o servidor recebe GET /health e a interface exibe o estado retornado com HTTP 200
