# Spec Delta

## Purpose

Definir a síntese da resposta em áudio falado em português brasileiro, para que a conversa possa ser ouvida e para que o áudio gerado sirva de entrada para a futura camada de conversão RVC.

## ADDED Requirements

## IN SCOPE

- Geração de áudio em português brasileiro a partir da resposta em texto
- Reprodução do áudio no navegador
- Ponto de extensão explícito para futura conversão RVC
- Erro de síntese sem perda da resposta em texto

## OUT OF SCOPE

- Conversão RVC, seleção de provedor e pré-carregamento de modelos
- Escolha de voz pela interface (configuração por ambiente nesta change)
- Conversão segmentada e indicadores de latência detalhados

### Requirement: Resposta falada em português brasileiro

O sistema SHALL gerar áudio falado em português brasileiro a partir da resposta em texto e SHALL reproduzi-lo no navegador após a resposta ser exibida.

#### Scenario: Resposta é ouvida após ser exibida

- **WHEN** o LLM responde a uma mensagem
- **THEN** o sistema exibe a resposta em texto e reproduz o áudio correspondente em português brasileiro

### Requirement: Voz configurável sem mudar código

O sistema SHALL permitir configurar a voz de síntese por ambiente, sem que a troca de voz exija mudança no código de síntese.

#### Scenario: Voz alterada por configuração

- **WHEN** a voz de síntese é alterada na configuração e uma nova resposta é gerada
- **THEN** o áudio é gerado com a nova voz configurada

### Requirement: Áudio passa por ponto de extensão para RVC

O sistema SHALL gerar o áudio de síntese através de um ponto de extensão explícito no backend, onde a futura camada RVC será inserida, sem que o frontend precise saber se houve conversão.

#### Scenario: Pipeline de áudio aceita camada futura

- **WHEN** o áudio de síntese é gerado
- **THEN** ele passa pelo ponto de extensão definido, que hoje o devolve sem alteração

### Requirement: Erro de síntese não apaga a resposta em texto

O sistema SHALL exibir um aviso explícito quando a síntese de fala falhar e SHALL manter a resposta em texto visível na conversa.

#### Scenario: Provedor de síntese indisponível

- **WHEN** a síntese de fala falha ao gerar o áudio de uma resposta
- **THEN** o sistema mantém a resposta em texto visível e exibe o aviso de voz indisponível
