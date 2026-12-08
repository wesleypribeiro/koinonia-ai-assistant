# Motor Rvc Persistente

## Purpose

Definir o ciclo de vida do motor de inferência RVC local, com pré-carregamento do modelo e permanência em memória, para que nenhuma conversão precise iniciar um novo processo Python.

## Requirements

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

### Requirement: Adaptador executa o Applio a partir do diretório do Applio

O adaptador SHALL trocar temporariamente o diretório de trabalho para o `RVC_APPLIO_PATH` ao instanciar o `VoiceConverter`, ao pré-carregar o modelo e a cada conversão, e SHALL restaurar o diretório anterior em seguida, mesmo se a operação falhar.

#### Scenario: Backend roda a partir de outro diretório

- **WHEN** o backend inicia e converte a partir de um diretório de trabalho diferente do código do Applio
- **THEN** a instanciação do conversor e a conversão acontecem a partir do diretório do Applio, e o provedor é marcado como disponível

#### Scenario: Diretório anterior é restaurado após a conversão

- **WHEN** uma conversão termina, com sucesso ou com falha
- **THEN** o diretório de trabalho do processo volta a ser o anterior à chamada ao Applio
