# Validacao Benchmark

## Purpose

Definir a validação dos benchmarks de conversão RVC com entradas diferentes, distinguindo a primeira conversão (fria) das conversões aquecidas e registrando os resultados medidos, para que os tempos de conversão do provedor local sejam conhecidos com textos variados — não só com o mesmo áudio curto repetido — sem inventar nenhum número.

## Requirements

### Requirement: Conjunto fixo de entradas variadas

O sistema SHALL medir a conversão com um conjunto fixo de textos em português brasileiro, de conteúdos diferentes, em 3 faixas de tamanho: curtos (1 frase), médios (3 a 5 frases) e longos (10 ou mais frases, multi-segmento). O conjunto SHALL incluir o texto de referência usado nas verificações anteriores, para comparabilidade. O conjunto SHALL ser fixo entre execuções, para que as medições sejam comparáveis.

#### Scenario: Conjunto cobre as três faixas

- **WHEN** a medição é executada
- **THEN** cada faixa (curto, médio, longo) tem pelo menos 2 textos medidos, de conteúdos diferentes

#### Scenario: Texto de referência incluído

- **WHEN** a medição é executada
- **THEN** o texto "Olá, eu sou a Koinonia, sua assistente pessoal." está entre as entradas medidas

### Requirement: Primeira conversão (fria) distinguida das aquecidas

O sistema SHALL distinguir a primeira conversão da execução (fria) das conversões seguintes (aquecidas). A primeira conversão SHALL ser a primeira medição da execução, feita após reiniciar o backend. O modelo já é pré-carregado na inicialização do backend, então "fria" significa primeira conversão após a subida — não carregamento do modelo.

#### Scenario: Primeira medição é a fria

- **WHEN** a medição é executada após reiniciar o backend
- **THEN** a primeira medição é registrada como fria e as demais como aquecidas

### Requirement: Métricas medidas, nunca inventadas

O sistema SHALL registrar, para cada entrada medida: o tempo total de parede (inclui Edge TTS, segmentação, conversão e rede local), o tempo RVC informado pelo backend (cabeçalho `X-Koinonia-RVC-Seconds`, quando há conversão), a quantidade de segmentos (`X-Koinonia-RVC-Segments`), o status RVC (`X-Koinonia-RVC`), o tamanho do áudio e o status HTTP. Valores ausentes (sem conversão) SHALL ser registrados como ausentes, nunca inventados.

#### Scenario: Entrada convertida registra as duas durações

- **WHEN** uma entrada é medida e a conversão acontece
- **THEN** o registro contém o tempo total medido e o tempo RVC informado pelo backend, com a quantidade de segmentos

#### Scenario: Entrada sem conversão registra a ausência

- **WHEN** uma entrada é medida e não há conversão
- **THEN** o tempo RVC e a quantidade de segmentos são registrados como ausentes, com o status RVC explicando o motivo

### Requirement: Resultados registrados em arquivo JSON

O sistema SHALL gravar os resultados da medição num arquivo JSON com: data e hora de início, URL do backend, provedor, modelo, valor de `RVC_SEGMENT_SECONDS` vigente e a lista de medições (identificador, faixa, texto, caracteres, fria/aquecida, tempo total, tempo RVC, segmentos, status RVC, tamanho do áudio e status HTTP). Quando a medição for feita com o provedor Colab ativo, o registro SHALL incluir também as condições do Colab: GPU efetiva da sessão, origem da URL do endpoint e duração da sessão até o momento da medição. O sistema SHALL também imprimir um resumo legível no terminal. O áudio das respostas SHALL NOT ser salvo — só o tamanho em bytes.

#### Scenario: Arquivo JSON contém todas as medições

- **WHEN** a medição termina
- **THEN** o arquivo JSON contém um registro por entrada medida, com todas as métricas

#### Scenario: Áudio não é salvo

- **WHEN** a medição é executada
- **THEN** nenhum arquivo de áudio é gravado pelo script

#### Scenario: Medição com o Colab registra as condições da sessão

- **WHEN** a medição é executada com o provedor Colab ativo
- **THEN** o arquivo JSON contém, além das métricas, a GPU efetiva da sessão, a origem da URL do endpoint e a duração da sessão

### Requirement: Ferramental sem dependência nova

O sistema SHALL fornecer o ferramental de medição usando somente a biblioteca padrão do Python, sem dependência nova, para rodar no Fedora sem instalação adicional. O ferramental SHALL usar os endpoints existentes (`GET /health` e `POST /synthesize`) e SHALL NOT mudar o backend nem o frontend.

#### Scenario: Script roda sem instalar nada

- **WHEN** o script é executado num Python 3 qualquer da máquina do Fedora
- **THEN** ele funciona sem instalar dependências
