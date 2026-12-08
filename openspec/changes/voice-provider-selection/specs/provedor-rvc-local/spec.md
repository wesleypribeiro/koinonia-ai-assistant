# Spec Delta

## ADDED Requirements

### Requirement: Saúde do provedor expõe o modelo carregado

O sistema SHALL expor no `GET /health`, no campo `rvc.model`, o nome do modelo RVC carregado quando o provedor local está disponível, e `null` quando não está.

#### Scenario: Provedor disponível expõe o modelo

- **WHEN** o backend está com o provedor local disponível e o modelo carregado
- **THEN** o `GET /health` responde com `rvc.model` igual ao nome do modelo carregado

#### Scenario: Provedor indisponível não expõe modelo

- **WHEN** o backend está com o provedor local indisponível
- **THEN** o `GET /health` responde com `rvc.model` igual a `null`
