# Spec Delta

## ADDED Requirements

### Requirement: Conversão segmentada de áudios longos

O sistema SHALL dividir o áudio da síntese em segmentos de no máximo `RVC_SEGMENT_SECONDS` segundos (padrão: 10, configurável por ambiente, validado entre 1 e 60) antes da conversão RVC, converter cada segmento com o provedor e concatenar os segmentos convertidos em um único áudio. Sem provedor, ou com o provedor indisponível, o áudio original SHALL ser devolvido sem segmentação.

#### Scenario: Áudio longo é convertido em segmentos

- **WHEN** o áudio da síntese é maior que o limite de segmento e o provedor local está disponível
- **THEN** o áudio é dividido em segmentos, cada segmento é convertido e o resultado é um único áudio concatenado

#### Scenario: Áudio curto não é segmentado

- **WHEN** o áudio da síntese é menor que o limite de segmento e o provedor local está disponível
- **THEN** o áudio é convertido em um único segmento

#### Scenario: Sem provedor, não há segmentação

- **WHEN** o áudio da síntese é gerado e o provedor local não está configurado ou está indisponível
- **THEN** o áudio original é devolvido sem segmentação

### Requirement: Segmentação informa quantidade e durações medidas

O sistema SHALL informar na resposta do `POST /synthesize`, quando a conversão acontece, a quantidade de segmentos convertidos e a duração total medida da conversão RVC.

#### Scenario: Resposta convertida informa segmentos e duração

- **WHEN** o áudio da síntese é convertido com o provedor local
- **THEN** a resposta informa a quantidade de segmentos e a duração total medida da conversão
