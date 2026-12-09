# Selecao Provedor Voz

## Purpose

Definir a tela de status do provedor de voz, a reprodução segmentada da resposta, os indicadores de latência e o aviso de voz personalizada indisponível, para que o estado do provedor local seja visível na interface e as respostas longas comecem a tocar sem esperar a síntese completa, sem que uma falha do provedor apague a conversa.

## Requirements

### Requirement: Tela de status do provedor de voz

O sistema SHALL exibir no cabeçalho do console JARVIS, como faixa compacta, o estado do provedor de voz local: nome do provedor, modelo carregado e disponibilidade, com o motivo explícito quando indisponível. A faixa SHALL consultar o `GET /health` ao carregar e SHALL oferecer atualização manual, sem polling automático.

#### Scenario: Provedor disponível com modelo carregado

- **WHEN** a página carrega e o backend responde com o provedor disponível e o modelo carregado
- **THEN** a faixa de status exibe o nome do provedor, o nome do modelo e a disponibilidade

#### Scenario: Provedor indisponível com motivo explícito

- **WHEN** a página carrega e o backend responde com o provedor indisponível
- **THEN** a faixa de status exibe o motivo da indisponibilidade informado pelo backend

#### Scenario: Backend fora do ar

- **WHEN** a página carrega e o backend não responde
- **THEN** a faixa de status exibe que o backend está indisponível, sem quebrar a página

#### Scenario: Atualização manual do status

- **WHEN** o usuário aciona a atualização manual na faixa de status
- **THEN** o sistema refaz a consulta ao `GET /health` e exibe o estado atualizado
