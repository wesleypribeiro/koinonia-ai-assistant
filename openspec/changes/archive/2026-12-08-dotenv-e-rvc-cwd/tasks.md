# Tasks — dotenv-e-rvc-cwd

> Aplicar somente após aprovação desta proposta. Nenhuma tarefa implementa o provedor Colab, a seleção de provedor, a conversão segmentada, a interface JARVIS ou a validação formal de benchmarks.

## 1. Revisão do rascunho existente contra a especificação aprovada

- [x] 1.1 Revisar o rascunho não commitado (`apps/api/app/config.py`, `apps/api/app/services/rvc_engine.py`, `apps/api/tests/test_config.py`, `apps/api/tests/test_rvc.py`) contra os requisitos desta change, ajustar o que divergir da especificação aprovada e verificar que o `git diff` final contém somente as duas correções e seus testes

  Revisão feita em 2026-12-08: o rascunho correspondia à spec — `load_dotenv(apps/api/.env, override=False)` antes da validação e `_in_applio_directory()` envolvendo instanciação, `get_vc` e `convert_audio`, com restauração em `finally`. Um ajuste: o teste do diretório cobria a restauração só no sucesso, mas o cenário da spec exige "com sucesso ou com falha" — adicionado `test_applio_backend_restores_cwd_when_conversion_fails` (conversor falso cuja conversão levanta erro; o teste prova o `ProviderError` e a restauração do diretório).

## 2. Testes automatizados

- [x] 2.1 Executar a suíte do backend e verificar que os 61 testes passam, incluindo o teste de que o `.env` supre o `APP_ENV` ausente e o teste de que o adaptador instancia e converte a partir do diretório do Applio e restaura o diretório anterior

  Verificado em 2026-12-08: **62 passed** (61 esperados + 1 teste novo de restauração em falha).
- [x] 2.2 Executar a suíte do frontend e verificar que os 16 testes passam sem alteração

  Verificado em 2026-12-08: **16 passed** (4 arquivos), sem alteração.

## 3. Verificação de ponta a ponta no Fedora

- [x] 3.1 Após o `git pull` no Fedora, subir o backend a partir de `apps/api` usando somente o `.env` (sem variáveis inline, sem `cd` para a pasta do Applio e sem `--app-dir`), e verificar que `GET /health` responde `rvc.available: true` e que `POST /synthesize` responde HTTP 200 com `X-Koinonia-RVC: converted`, registrando as durações observadas sem inventar valores

  Verificado em 2026-12-08 no Fedora do Wesley, com o modelo de exemplo `Eric_Cartman_PTBR`:
  - Backend subiu a partir de `apps/api` usando somente o `.env` (sem variáveis inline, sem `cd` para a pasta do Applio e sem `--app-dir`).
  - `GET /health`: `rvc.available: true`.
  - `POST /synthesize` (texto "Olá, eu sou a Koinonia, sua assistente pessoal.", saída `/tmp/saida.wav`): HTTP 200, cabeçalho `X-Koinonia-RVC: converted`, `audio/wav`, 294444 bytes nas duas chamadas, medido com `time curl` — 1ª em 64,75 s e 2ª em 5,76 s (tempos totais, incluindo Edge TTS). A 1ª chamada foi anômala: Wesley estava com um serviço de edição de vídeo rodando em segundo plano, consumindo CPU durante a conversão. A 2ª (5,76 s) é consistente com a 2ª chamada da verificação 3.4 (5,87 s).
  - Tropeço na verificação: o env do Applio não tinha o `python-dotenv` instalado (`ModuleNotFoundError: No module named 'dotenv'` em `config.py` linha 13); resolvido com `python -m pip install "python-dotenv==1.2.4"` no env do Applio. Também faltavam as linhas `RVC_` no `.env` (estavam comentadas); preenchidas com os caminhos do modelo de exemplo antes de reiniciar o servidor.

## 4. Documentação e verificação final

- [x] 4.1 Atualizar o `README.md` com o fluxo simples de execução no Fedora (a partir de `apps/api`, com o `.env`) e verificar seguindo apenas os passos documentados

  Verificado em 2026-12-08: seção "Voz personalizada (RVC local)" atualizada com o comando simples (`cd apps/api` + uvicorn com o Python do env do Applio, sem inline e sem `--app-dir`), mantendo o histórico da verificação 3.4 e a nota do `edge-tts==7.4.2`.
- [x] 4.2 Executar a sequência completa de verificação (tipos, lint, testes de frontend e backend) e verificar que todos os comandos terminam com sucesso

  Verificado em 2026-12-08: backend 62 passed, frontend 16 passed, `typecheck` OK, `lint` OK, `format:check` OK, `build:web` OK.

## Workflow follow-up

- Arquivar a change após a revisão e a aprovação, movendo-a para `openspec/changes/archive/` e promovendo as especificações para `openspec/specs/`.
- Verificar o resultado arquivado antes de iniciar a próxima change.
