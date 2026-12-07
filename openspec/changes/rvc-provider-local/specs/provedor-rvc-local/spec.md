# Spec Delta

## Purpose

Definir o provedor local de conversão de voz RVC, que transforma o áudio da síntese com o modelo autorizado exportado do Applio, funcionando independentemente do Colab e sem serviço externo de GPU.

## ADDED Requirements

## IN SCOPE

- Conversão de áudio com modelo RVC local (.pth e .index)
- Interface de provedor de voz compartilhada com o futuro provedor Colab
- Validação de parâmetros e de áudio de entrada
- Erro explícito quando o provedor está indisponível

## OUT OF SCOPE

- Provedor Colab e seleção de provedor pela interface
- Conversão segmentada e indicadores de latência detalhados
- Treinamento ou exportação de modelos RVC
- Interface JARVIS e gravação de Reels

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
