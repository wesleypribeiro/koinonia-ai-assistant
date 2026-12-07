# Spec Delta

## Purpose

Definir o ciclo de vida do motor de inferência RVC local, com pré-carregamento do modelo e permanência em memória, para que nenhuma conversão precise iniciar um novo processo Python.

## ADDED Requirements

## IN SCOPE

- Pré-carregamento do modelo na inicialização do backend
- Motor persistente em memória durante a sessão
- Reutilização do motor entre conversões
- Falha explícita quando os arquivos do modelo não existem

## OUT OF SCOPE

- Provedor Colab e troca de modelo em quente
- Conversão segmentada e otimização formal de latência
- Treinamento ou exportação de modelos

### Requirement: Modelo pré-carregado na inicialização

O sistema SHALL pré-carregar o modelo RVC configurado na inicialização do backend, antes da primeira conversão.

#### Scenario: Backend inicia com o modelo carregado

- **WHEN** o backend inicia com o modelo RVC configurado
- **THEN** o modelo está carregado em memória antes da primeira conversão

### Requirement: Nenhum processo novo por conversão

O sistema SHALL NOT iniciar um novo processo Python para cada conversão; o motor de inferência SHALL permanecer ativo durante a sessão e ser reutilizado entre conversões.

#### Scenario: Segunda conversão reutiliza o motor

- **WHEN** uma segunda conversão é solicitada na mesma sessão
- **THEN** o sistema reutiliza o motor já carregado, sem iniciar um novo processo

### Requirement: Arquivos do modelo ausentes falham de forma explícita

O sistema SHALL validar na inicialização que os arquivos `.pth` e `.index` configurados existem e são legíveis, e SHALL registrar o provedor como indisponível com erro explícito quando não existirem.

#### Scenario: Arquivo do modelo ausente na inicialização

- **WHEN** o backend inicia com o caminho de um modelo inexistente configurado
- **THEN** o provedor local é marcado como indisponível e o erro identifica o arquivo ausente

### Requirement: Instalação do Applio não é modificada

O sistema SHALL usar a instalação existente do Applio somente por leitura e SHALL NOT modificá-la permanentemente para integrar o motor de inferência.

#### Scenario: Integração sem modificação do Applio

- **WHEN** o motor de inferência é carregado e usado
- **THEN** nenhum arquivo da instalação existente do Applio é alterado permanentemente
