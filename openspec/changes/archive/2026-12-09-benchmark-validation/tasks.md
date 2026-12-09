# Tasks — benchmark-validation

> Aprovação dispensada por Wesley ("pode começar direto" e "vamos seguir para o próximo passo"). A proposta, o design e os deltas de spec foram escritos antes do código de implementação. O provedor Colab foi removido do desenvolvimento — esta change valida SÓ o provedor local. Nenhuma tarefa mede o Colab, otimiza a conversão ou treina modelos.

## 1. Proposta, design e specs

- [x] 1.1 Escrever `proposal.md` (porquê, o que muda, capacidades, impacto)
- [x] 1.2 Escrever `design.md` (contexto, goals/non-goals, decisões com racional e alternativas)
- [x] 1.3 Escrever `tasks.md` (esta lista)
- [x] 1.4 Escrever o delta de spec em `specs/validacao-benchmark/spec.md` (nova spec: conjunto de entradas, fria vs aquecida, métricas medidas, registro em JSON, ferramental sem dependência nova)

## 2. Implementação — ferramental de medição

- [x] 2.1 Criar `apps/api/scripts/benchmark_synthesize.py` (somente biblioteca padrão): ler o `GET /health` (registrar `rvc.provider` e `rvc.model`); para cada texto do conjunto, chamar o `POST /synthesize`, medir o tempo total de parede com `time.monotonic()`, ler os cabeçalhos `X-Koinonia-RVC`, `X-Koinonia-RVC-Segments` e `X-Koinonia-RVC-Seconds`, registrar o tamanho do áudio e o status HTTP; a primeira medição da execução é fria (`cold: true`) e as demais aquecidas; gravar `benchmark-results-<AAAAMMDD-HHMMSS>.json` (ou o caminho de `--output`) com `started_at`, `base_url`, `provider`, `model`, `segment_seconds` e `measurements`; imprimir tabela-resumo no terminal; não salvar o áudio das respostas; argumentos: `--base-url` (padrão `http://127.0.0.1:8000`), `--texts` (padrão `benchmark_texts.json` ao lado do script), `--output`, `--segment-seconds` (padrão 10)
- [x] 2.2 Criar `apps/api/scripts/benchmark_texts.json` com 6 textos em português brasileiro, cada um com `id`, `label` e `text`: 2 curtos (1 frase — incluindo "Olá, eu sou a Koinonia, sua assistente pessoal."), 2 médios (3 a 5 frases, conteúdos diferentes) e 2 longos (10 ou mais frases, multi-segmento, conteúdos diferentes)
- [x] 2.3 Criar `apps/api/tests/test_benchmark.py`: carregar o script por caminho (importlib, sem empacotá-lo); testar com `urllib.request.urlopen` falso e relógio falso — medição do tempo total, leitura dos cabeçalhos RVC, rótulo frio/aquecida por ordem de execução, ausência de cabeçalhos quando não há conversão, gravação do JSON com todos os campos e resumo impresso; nenhum teste faz HTTP real nem chama OpenAI, Whisper, Edge TTS ou Applio
- [x] 2.4 Executar a sequência completa de verificação (tipos, lint, format, testes de frontend e backend, build) e verificar que todos os comandos terminam com sucesso

  Verificado em 2026-12-09 (VM): backend Pytest **92 passed** (82 + 10 novos); frontend Vitest **62 passed**; `typecheck` OK; `lint` OK; `format:check` OK; `build:web` OK.

## 3. Medição real no Fedora (Wesley)

- [x] 3.1 Após o `git pull` no Fedora: reiniciar o backend a partir de `apps/api` usando somente o `.env` (para que a primeira medição seja a fria), rodar o script com `python3 apps/api/scripts/benchmark_synthesize.py` (ou com o Python do env do Applio) e enviar o arquivo JSON gerado e o resumo impresso; registrar as condições da medição (modelo, `RVC_SEGMENT_SECONDS` vigente, carga em segundo plano se houver) e os números observados, sem inventar valores

## Medição 3.1 (2026-12-09, Fedora)

Concluída por Wesley com o script `apps/api/scripts/benchmark_synthesize.py`, após reiniciar o backend a partir de `apps/api` usando somente o `.env`. Modelo `Eric_Cartman_PTBR`, provedor `rvc-local`, segmentos de até 10 s (`RVC_SEGMENT_SECONDS=10`); tempos totais incluindo Edge TTS. Arquivo `benchmark-results-20261209-114319.json` (gravado no Fedora). Todos `converted`.

| id | fria | total (s) | RVC (s) | segmentos | status |
| --- | --- | --- | --- | --- | --- |
| curto-saudacao | sim | 10,27 | 8,75 | 1 | converted |
| curto-pergunta | não | 6,98 | 5,79 | 1 | converted |
| medio-agenda | não | 23,63 | 20,31 | 2 | converted |
| medio-numeros | não | 32,82 | 26,05 | 3 | converted |
| longo-narracao | não | 53,22 | 45,40 | 5 | converted |
| longo-explicacao | não | 56,48 | 47,79 | 4 | converted |

O RVC domina o tempo total; textos longos levam ~50 s no total, mas a reprodução segmentada faz o primeiro trecho tocar antes da síntese completa.

## 4. Documentação

- [x] 4.1 Atualizar o `README.md` com o conjunto de entradas, o script e o procedimento de medição

## Workflow follow-up

- Arquivar a change após a medição 3.1 no Fedora, movendo-a para `openspec/changes/archive/` e promovendo a spec `validacao-benchmark` para `openspec/specs/`.
- Verificar o resultado arquivado antes de iniciar a próxima change.
