# Spec Delta

## MODIFIED Requirements

### Requirement: Tela de status do provedor de voz

O sistema SHALL exibir no cabeçalho do console JARVIS, como faixa compacta, o estado do provedor de voz ativo: nome do provedor, modelo carregado e disponibilidade, com o motivo explícito quando indisponível. Quando o fallback está ativo, a faixa SHALL exibir também o motivo do fallback informado pelo backend (`rvc.fallback_reason`), sem mudança de layout. A faixa SHALL consultar o `GET /health` ao carregar e SHALL oferecer atualização manual, sem polling automático.

#### Scenario: Fallback ativo exibe o motivo

- **WHEN** a página carrega e o backend responde com o provedor local ativo como fallback, com `fallback_reason` preenchido
- **THEN** a faixa de status exibe o nome do provedor local, o nome do modelo e o motivo do fallback

#### Scenario: Provedor principal ativo não exibe motivo de fallback

- **WHEN** a página carrega e o backend responde com o provedor principal ativo e `fallback_reason` ausente
- **THEN** a faixa de status exibe o nome do provedor e o nome do modelo, sem nenhum motivo de fallback
