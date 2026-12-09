# Provedor Rvc Colab

## Purpose

Definir o provedor Colab de conversão de voz RVC, que transforma o áudio da síntese com o modelo em execução no notebook do Colab, por HTTP, como provedor principal, com o local como fallback automático, mantendo o caráter experimental e o fluxo manual de sessão — sem automação da sessão do Colab, túnel automático ou mecanismo para contornar restrições do serviço.

## Requirements

### Requirement: Conversão de áudio com o modelo RVC no Colab por HTTP

O sistema SHALL converter o áudio da síntese com o modelo RVC em execução no notebook do Colab, por HTTP, atrás da interface de provedor de voz, e SHALL devolver áudio WAV reproduzível no navegador.

#### Scenario: Resposta falada com a voz do Colab

- **WHEN** o LLM responde e o provedor Colab está configurado como principal e disponível
- **THEN** o sistema reproduz a resposta com a voz do modelo RVC em execução no Colab

#### Scenario: Endpoint responde com WAV

- **WHEN** uma conversão é solicitada ao endpoint do Colab
- **THEN** o sistema envia o áudio WAV com os parâmetros RVC e recebe de volta áudio WAV reproduzível

### Requirement: Endpoint do Colab por URL de ambiente, informada manualmente

O sistema SHALL obter a URL completa do endpoint de conversão da variável `RVC_COLAB_ENDPOINT_URL`, informada manualmente a cada sessão do Colab, e SHALL NOT presumir caminho, descobrir a URL automaticamente ou manter a sessão viva. Sem a URL, o provedor Colab SHALL ficar indisponível com motivo explícito e o backend SHALL subir normalmente com o provedor local.

#### Scenario: URL ausente deixa o Colab indisponível sem derrubar o backend

- **WHEN** o backend inicia com o Colab como principal e sem `RVC_COLAB_ENDPOINT_URL`
- **THEN** o provedor Colab fica indisponível com o motivo explícito e o provedor local assume

#### Scenario: URL configurada permite a conversão

- **WHEN** o backend inicia com `RVC_COLAB_ENDPOINT_URL` apontando para o endpoint no ar
- **THEN** o provedor Colab fica disponível para conversão

### Requirement: Seleção do provedor principal por ambiente

O sistema SHALL selecionar o provedor principal pela variável `RVC_PROVIDER` (`rvc-local` ou `rvc-colab`, padrão `rvc-local`) e SHALL rejeitar valor inválido com erro explícito na inicialização, sem iniciar o serviço.

#### Scenario: Valor inválido derruba o backend com erro explícito

- **WHEN** o backend inicia com `RVC_PROVIDER` fora dos valores válidos
- **THEN** o serviço falha na inicialização identificando a variável inválida

#### Scenario: Sem a variável, o local continua sendo o principal

- **WHEN** o backend inicia sem `RVC_PROVIDER`
- **THEN** o provedor local é o principal e o comportamento atual é preservado

### Requirement: Fallback automático para o provedor local

O sistema SHALL, quando o provedor principal falhar ou estiver indisponível, tentar o outro provedor uma vez na mesma requisição, e SHALL devolver o áudio original com o motivo explícito quando os dois falharem, sem quebrar a conversa.

#### Scenario: Colab falha e o local converte na mesma requisição

- **WHEN** a conversão pelo Colab falha e o provedor local está disponível
- **THEN** o sistema converte com o local e devolve o áudio convertido

#### Scenario: Os dois provedores falham e o áudio original volta

- **WHEN** a conversão falha no Colab e no local
- **THEN** o sistema devolve o áudio original da síntese com o motivo explícito

### Requirement: Falha do Colab desativa o provedor até o reinício

O sistema SHALL, após uma falha de conversão pelo Colab, marcar o provedor Colab como indisponível com o motivo registrado até o reinício do backend, e SHALL NOT tentar o Colab de novo nas requisições seguintes até o reinício.

#### Scenario: Falha desativa o Colab e as próximas vão direto para o local

- **WHEN** uma conversão pelo Colab falha
- **THEN** as conversões seguintes usam o provedor local sem tentar o Colab, até o reinício do backend

### Requirement: Conversão segmentada também no Colab

O sistema SHALL dividir o áudio da síntese em segmentos de no máximo `RVC_SEGMENT_SECONDS` segundos antes da conversão pelo Colab, converter cada segmento com uma chamada HTTP, na ordem, e concatenar os segmentos convertidos em um único áudio, informando a quantidade de segmentos e as durações medidas como no provedor local.

#### Scenario: Áudio longo é convertido em segmentos no Colab

- **WHEN** o áudio da síntese é maior que o limite de segmento e o provedor Colab está disponível
- **THEN** o áudio é dividido em segmentos, cada segmento é convertido por uma chamada HTTP e o resultado é um único áudio concatenado

### Requirement: Saúde expõe o provedor ativo e o motivo do fallback

O sistema SHALL expor no `GET /health`, no campo `rvc.provider`, o nome do provedor ativo (o que o pipeline vai usar agora), no campo `rvc.model` o nome do modelo ativo, e no campo `rvc.fallback_reason` o motivo do fallback quando o principal configurado está indisponível e o local está ativo. Sem nenhum provedor disponível, o campo `rvc.reason` SHALL trazer o motivo explícito.

#### Scenario: Colab ativo é exposto como provedor

- **WHEN** o backend está com o provedor Colab disponível
- **THEN** o `GET /health` responde com `rvc.provider` igual a `rvc-colab` e `rvc.model` igual ao nome do modelo em execução no Colab

#### Scenario: Fallback ativo expõe o motivo

- **WHEN** o backend está com o Colab indisponível e o local ativo como fallback
- **THEN** o `GET /health` responde com `rvc.provider` igual a `rvc-local` e `rvc.fallback_reason` explicando por que o Colab caiu

#### Scenario: Nenhum provedor disponível expõe o motivo

- **WHEN** o backend está sem nenhum provedor disponível
- **THEN** o `GET /health` responde com `rvc.provider` igual a `null` e `rvc.reason` com o motivo explícito

### Requirement: Duração de cada conversão pelo Colab é registrada

O sistema SHALL registrar a duração medida de cada conversão pelo Colab (por segmento e total), para que a validação posterior de benchmarks use dados reais.

#### Scenario: Conversão pelo Colab registra sua duração

- **WHEN** uma conversão pelo Colab é concluída
- **THEN** o sistema registra a duração medida da conversão, sem inventar ou estimar o valor

### Requirement: Provedor Colab permanece experimental

O sistema SHALL manter o provedor Colab identificado como experimental na documentação até que a verificação desta change registre o fluxo manual de integração dentro dos termos de utilização do Colab, e SHALL NOT implementar nenhuma automação para iniciar, manter viva ou reiniciar a sessão do Colab, nenhum túnel automático e nenhum mecanismo para contornar restrições do serviço.

#### Scenario: Documentação mantém o rótulo experimental

- **WHEN** a documentação do provedor Colab é consultada
- **THEN** ela identifica o provedor como experimental e descreve o fluxo manual de sessão

#### Scenario: Nenhuma automação da sessão do Colab existe

- **WHEN** o código do backend é inspecionado
- **THEN** não há código que inicie, mantenha viva ou reinicie sessão do Colab, nem túnel automático
