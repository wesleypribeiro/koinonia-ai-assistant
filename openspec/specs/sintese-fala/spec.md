# Sintese Fala

## Purpose

Definir a síntese da resposta em áudio falado em português brasileiro, para que a conversa possa ser ouvida e para que o áudio gerado sirva de entrada para a futura camada de conversão RVC.

## Requirements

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

O sistema SHALL gerar o áudio de síntese através de um ponto de extensão explícito no backend, onde a camada RVC é inserida, sem que o frontend precise saber se houve conversão. Quando o provedor local está configurado e disponível, o áudio passa pela conversão RVC antes da reprodução; quando não está, o áudio original da síntese é devolvido sem alteração.

#### Scenario: Pipeline de áudio aceita camada futura

- **WHEN** o áudio de síntese é gerado e o provedor local não está configurado
- **THEN** ele passa pelo ponto de extensão definido, que o devolve sem alteração

#### Scenario: Áudio convertido pelo provedor local

- **WHEN** o áudio de síntese é gerado e o provedor local está configurado e disponível
- **THEN** o áudio passa pela conversão RVC no ponto de extensão antes de ser reproduzido

### Requirement: Erro de síntese não apaga a resposta em texto

O sistema SHALL exibir um aviso explícito quando a síntese de fala falhar e SHALL manter a resposta em texto visível na conversa.

#### Scenario: Provedor de síntese indisponível

- **WHEN** a síntese de fala falha ao gerar o áudio de uma resposta
- **THEN** o sistema mantém a resposta em texto visível e exibe o aviso de voz indisponível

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
