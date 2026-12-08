# Spec Delta

## MODIFIED Requirements

### Requirement: Áudio passa por ponto de extensão para RVC

O sistema SHALL gerar o áudio de síntese através de um ponto de extensão explícito no backend, onde a camada RVC é inserida, sem que o frontend precise saber se houve conversão. Quando o provedor local está configurado e disponível, o áudio passa pela conversão RVC antes da reprodução; quando não está, o áudio original da síntese é devolvido sem alteração.

#### Scenario: Pipeline de áudio aceita camada futura

- **WHEN** o áudio de síntese é gerado e o provedor local não está configurado
- **THEN** ele passa pelo ponto de extensão definido, que o devolve sem alteração

#### Scenario: Áudio convertido pelo provedor local

- **WHEN** o áudio de síntese é gerado e o provedor local está configurado e disponível
- **THEN** o áudio passa pela conversão RVC no ponto de extensão antes de ser reproduzido
