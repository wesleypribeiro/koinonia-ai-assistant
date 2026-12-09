# Provedor Rvc Local

## Purpose

Definir o provedor local de conversão de voz RVC, que transforma o áudio da síntese com o modelo autorizado exportado do Applio, funcionando independentemente do Colab e sem serviço externo de GPU.

## Requirements

### Requirement: Conversão de áudio com o modelo RVC local

O sistema SHALL converter o áudio da síntese com o modelo RVC local configurado e SHALL devolver áudio reproduzível no navegador, sem depender do Colab ou de serviço externo de GPU.

#### Scenario: Resposta falada com a voz personalizada

- **WHEN** o LLM responde e o provedor local está configurado e disponível
- **THEN** o sistema reproduz a resposta com a voz do modelo RVC local

### Requirement: Somente modelos autorizados, configurados por caminho

O sistema SHALL usar somente modelos RVC autorizados, configurados por caminho fora do repositório, e SHALL NOT copiar, versionar ou disponibilizar publicamente os arquivos `.pth` e `.index`.

#### Scenario: Modelo configurado por caminho fora do repositório

- **WHEN** o backend inicia com os caminhos do modelo autorizado configurados
- **THEN** o provedor local usa esses arquivos no local configurado, sem copiá-los para o repositório

### Requirement: Validação de parâmetros de conversão

O sistema SHALL validar os parâmetros de conversão recebidos e SHALL rejeitar valores inválidos com erro explícito, sem iniciar a conversão.

#### Scenario: Parâmetro de conversão inválido é rejeitado

- **WHEN** uma conversão é solicitada com um parâmetro fora do intervalo válido
- **THEN** o sistema responde com erro de validação e não executa a conversão

### Requirement: Provedor indisponível não quebra a conversa

O sistema SHALL exibir um aviso explícito quando o provedor local estiver indisponível e SHALL manter a resposta em texto e o áudio original da síntese audíveis nesse caso.

#### Scenario: Modelo não configurado durante a conversa

- **WHEN** o LLM responde e o provedor local não está configurado
- **THEN** o sistema reproduz o áudio original da síntese e exibe o aviso de voz personalizada indisponível

### Requirement: Duração de cada conversão é registrada

O sistema SHALL registrar a duração de cada conversão local, para que a validação posterior de benchmarks use dados reais.

#### Scenario: Conversão registra sua duração

- **WHEN** uma conversão local é concluída
- **THEN** o sistema registra a duração da conversão, sem inventar ou estimar o valor

### Requirement: Saúde do provedor expõe o modelo carregado

O sistema SHALL expor no `GET /health`, no campo `rvc.model`, o nome do modelo RVC carregado quando o provedor local está disponível, e `null` quando não está. O campo `rvc.provider` SHALL trazer o nome do provedor (`rvc-local`) quando houver provedor configurado, e `null` quando não houver.

#### Scenario: Provedor disponível expõe o modelo

- **WHEN** o backend está com o provedor local disponível e o modelo carregado
- **THEN** o `GET /health` responde com `rvc.model` igual ao nome do modelo carregado

#### Scenario: Provedor indisponível não expõe modelo

- **WHEN** o backend está com o provedor local indisponível
- **THEN** o `GET /health` responde com `rvc.model` igual a `null`

### Requirement: Provedor local como fallback automático do principal

O sistema SHALL usar o provedor local como fallback automático quando o provedor principal (Colab) estiver indisponível ou falhar na conversão: o pipeline SHALL tentar o provedor local na mesma requisição e SHALL devolver o áudio convertido pelo local nesse caso. O comportamento de conversão local não muda; sem nenhum provedor disponível, o áudio original continua sendo devolvido com o motivo explícito.

#### Scenario: Colab indisponível e o local assume

- **WHEN** o LLM responde, o Colab está indisponível e o provedor local está disponível
- **THEN** o sistema reproduz a resposta com a voz do modelo RVC local

#### Scenario: Colab falha durante a conversão e o local assume na mesma requisição

- **WHEN** a conversão pelo Colab falha e o provedor local está disponível
- **THEN** o sistema converte o áudio com o local e devolve o áudio convertido, sem quebrar a conversa
