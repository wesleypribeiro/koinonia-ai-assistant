# Spec Delta

## MODIFIED Requirements

### Requirement: Resultados registrados em arquivo JSON

O sistema SHALL gravar os resultados da medição num arquivo JSON com: data e hora de início, URL do backend, provedor, modelo, valor de `RVC_SEGMENT_SECONDS` vigente e a lista de medições (identificador, faixa, texto, caracteres, fria/aquecida, tempo total, tempo RVC, segmentos, status RVC, tamanho do áudio e status HTTP). Quando a medição for feita com o provedor Colab ativo, o registro SHALL incluir também as condições do Colab: GPU efetiva da sessão, origem da URL do endpoint e duração da sessão até o momento da medição. O sistema SHALL também imprimir um resumo legível no terminal. O áudio das respostas SHALL NOT ser salvo — só o tamanho em bytes.

#### Scenario: Medição com o Colab registra as condições da sessão

- **WHEN** a medição é executada com o provedor Colab ativo
- **THEN** o arquivo JSON contém, além das métricas, a GPU efetiva da sessão, a origem da URL do endpoint e a duração da sessão
