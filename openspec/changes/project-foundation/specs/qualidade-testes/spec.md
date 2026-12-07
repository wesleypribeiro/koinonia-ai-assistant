# Spec Delta

## Purpose

Estabelecer a base de qualidade e testes automatizados do projeto, com verificação reproduzível para frontend e backend, para que cada change futura seja validada por testes e não apenas por inspeção manual.

## ADDED Requirements

## IN SCOPE

- TypeScript estrito, lint e formatação no frontend
- Vitest e React Testing Library no frontend
- Pytest no backend
- Comandos documentados de verificação e testes

## OUT OF SCOPE

- Cobertura mínima obrigatória de código nesta change
- Testes de conversa por voz, RVC, TTS ou interface JARVIS
- Pipeline de CI/CD e hospedagem de produção

### Requirement: Verificação de tipos e lint no frontend

O frontend SHALL ter TypeScript em modo estrito e lint configurados, com comandos documentados que falham quando há erro de tipo ou de lint.

#### Scenario: Erro de tipo é detectado pela verificação

- **WHEN** o desenvolvedor executa o comando documentado de verificação de tipos com um erro de tipo presente
- **THEN** o comando termina com falha e indica o arquivo e o erro

### Requirement: Testes automatizados no frontend com Vitest

O frontend SHALL ter Vitest e React Testing Library configurados, com pelo menos um teste de exemplo que passa, e um comando documentado para executar a suíte.

#### Scenario: Suíte de testes do frontend passa

- **WHEN** o desenvolvedor executa o comando documentado de testes do frontend
- **THEN** a suíte executa e termina com sucesso, incluindo o teste de exemplo

### Requirement: Testes automatizados no backend com Pytest

O backend SHALL ter Pytest configurado, com pelo menos um teste de exemplo que passa — incluindo um teste do endpoint `GET /health` — e um comando documentado para executar a suíte.

#### Scenario: Suíte de testes do backend passa

- **WHEN** o desenvolvedor executa o comando documentado de testes do backend
- **THEN** a suíte executa e termina com sucesso, incluindo o teste do endpoint de saúde

### Requirement: Comandos únicos de verificação documentados

O repositório SHALL documentar comandos únicos para verificar tipos, lint e testes de frontend e backend, de forma que a mesma sequência produza o mesmo resultado em outra máquina com os mesmos pré-requisitos.

#### Scenario: Verificação completa é reproduzível

- **WHEN** o desenvolvedor executa a sequência completa de verificação documentada no `README.md`
- **THEN** todos os comandos terminam com sucesso em um ambiente limpo com os pré-requisitos instalados
