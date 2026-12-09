# Spec Delta

## MODIFIED Requirements

### Requirement: Provedor local como fallback automático do principal

O sistema SHALL usar o provedor local como fallback automático quando o provedor principal (Colab) estiver indisponível ou falhar na conversão: o pipeline SHALL tentar o provedor local na mesma requisição e SHALL devolver o áudio convertido pelo local nesse caso. O comportamento de conversão local não muda; sem nenhum provedor disponível, o áudio original continua sendo devolvido com o motivo explícito.

#### Scenario: Colab indisponível e o local assume

- **WHEN** o LLM responde, o Colab está indisponível e o provedor local está disponível
- **THEN** o sistema reproduz a resposta com a voz do modelo RVC local

#### Scenario: Colab falha durante a conversão e o local assume na mesma requisição

- **WHEN** a conversão pelo Colab falha e o provedor local está disponível
- **THEN** o sistema converte o áudio com o local e devolve o áudio convertido, sem quebrar a conversa
