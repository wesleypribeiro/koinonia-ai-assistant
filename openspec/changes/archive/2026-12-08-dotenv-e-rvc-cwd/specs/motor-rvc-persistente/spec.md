# Spec Delta

## ADDED Requirements

### Requirement: Adaptador executa o Applio a partir do diretório do Applio

O adaptador SHALL trocar temporariamente o diretório de trabalho para o `RVC_APPLIO_PATH` ao instanciar o `VoiceConverter`, ao pré-carregar o modelo e a cada conversão, e SHALL restaurar o diretório anterior em seguida, mesmo se a operação falhar.

#### Scenario: Backend roda a partir de outro diretório

- **WHEN** o backend inicia e converte a partir de um diretório de trabalho diferente do código do Applio
- **THEN** a instanciação do conversor e a conversão acontecem a partir do diretório do Applio, e o provedor é marcado como disponível

#### Scenario: Diretório anterior é restaurado após a conversão

- **WHEN** uma conversão termina, com sucesso ou com falha
- **THEN** o diretório de trabalho do processo volta a ser o anterior à chamada ao Applio
