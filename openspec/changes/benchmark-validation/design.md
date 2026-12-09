# Design — benchmark-validation

## Context

Ver `proposal.md` — Why. Estado atual: `jarvis-interface` arquivada em 2026-12-09, verificada no navegador real no Fedora. Todas as medições de conversão até hoje usam o mesmo texto curto ("Olá, eu sou a Koinonia, sua assistente pessoal.", 294444 bytes, 1 segmento): 3.4 — 8,27 s / 5,87 s (totais incluindo Edge TTS); 3.1 — 64,75 s (anômala, edição de vídeo em segundo plano) / 5,76 s; `voice-provider-selection` — total 7,36 s (RVC 6,27 s) / total 5,59 s (RVC 4,61 s). Os benchmarks originais de Wesley (mesmo áudio ~5 s repetido, CPU Fedora 4 threads): primeira 18,34 s, média aquecida 5,40 s. O provedor Colab foi removido do desenvolvimento (commit `659bf34`). O backend já expõe tudo o que a medição precisa: `GET /health` com `rvc.provider` e `rvc.model`, e o `POST /synthesize` com `X-Koinonia-RVC`, `X-Koinonia-RVC-Segments` e `X-Koinonia-RVC-Seconds` quando há conversão. A fundação proíbe modificar permanentemente a instalação do Applio e versionar modelos, voz e gravações.

## Goals / Non-Goals

**Goals:**

- Medir a conversão RVC com entradas diferentes (textos curtos, médios e longos, de conteúdos variados), não só o mesmo áudio curto repetido.
- Distinguir a primeira conversão (fria) das conversões aquecidas, com o procedimento explícito de reiniciar o backend antes da execução.
- Medir dois números por entrada, sem inventar nenhum: o tempo total de parede (inclui Edge TTS) e o tempo RVC (cabeçalho `X-Koinonia-RVC-Seconds`), mais a quantidade de segmentos e o tamanho do áudio.
- Registrar os resultados num arquivo JSON padronizado, comparável entre execuções, e imprimir um resumo legível no terminal.
- O ferramental roda no Fedora sem dependência nova (somente biblioteca padrão), no mesmo ambiente Python do Applio ou em qualquer Python 3.
- Nenhuma mudança no backend nem no frontend.

**Non-Goals:**

- Provedor Colab (removido do desenvolvimento) ou qualquer medição em GPU externa.
- Validar ou re-medir os números históricos do Colab — permanecem como referência histórica.
- Otimizar a conversão (segmentação, threads, modelo): esta change só mede; otimização, se necessária, é change futura.
- Treinamento ou exportação de novos modelos RVC.
- Medição de latência percebida no navegador (já coberta pelos indicadores de latência da `voice-provider-selection`).
- Qualquer modificação na instalação do Applio (código, dados ou ambiente Python dele).

## Decisions

### 1. Script externo em biblioteca padrão, contra um backend já rodando

**Decisão:** novo script `apps/api/scripts/benchmark_synthesize.py`, usando só `urllib`, `json`, `time`, `argparse` e `sys`. Ele recebe a URL base do backend (padrão `http://127.0.0.1:8000`), lê o `GET /health` (registra `rvc.provider` e `rvc.model`), chama o `POST /synthesize` para cada texto do conjunto e grava os resultados. A execução é `python3 apps/api/scripts/benchmark_synthesize.py` (ou com o Python do env do Applio — tanto faz, só usa a biblioteca padrão).

**Racional:** o script não precisa de nenhuma dependência que o env do Applio não tenha — a lição das verificações anteriores (`python-dotenv`, `openai`, `python-multipart` ausentes no env) mostra que cada dependência nova é um ponto de falha no Fedora. Um script stdlib roda em qualquer Python 3 da máquina.

**Alternativas consideradas:**
- Novo endpoint `POST /benchmark` no backend — rejeitado: mudaria a superfície da API para uma medição pontual; o `/synthesize` e o `/health` já expõem tudo o que é preciso.
- Medir chamando o motor RVC diretamente (importar o `PersistentRVCEngine`) — rejeitado: mediria só a conversão isolada, fora do caminho real (Edge TTS + segmentação + HTTP); as verificações anteriores medem o caminho real, e a comparabilidade com elas exige o mesmo caminho.
- Script com `httpx`/`requests` — rejeitado: dependência nova no Fedora; `urllib` basta para POST JSON e leitura de cabeçalhos.

### 2. Conjunto fixo de 6 textos em JSON, em 3 faixas de tamanho

**Decisão:** `apps/api/scripts/benchmark_texts.json` com 6 textos em português brasileiro, cada um com `id`, `label` (curto/médio/longo) e `text`:
- `curto-saudacao`: "Olá, eu sou a Koinonia, sua assistente pessoal." — o texto de referência usado em todas as verificações anteriores, para comparabilidade.
- `curto-pergunta`: uma pergunta curta, de conteúdo diferente.
- `medio-agenda`: 3 a 4 frases (saudação + compromissos + pergunta).
- `medio-numeros`: 3 a 4 frases com números e datas (conteúdo fonético diferente).
- `longo-narracao`: 10 ou mais frases, texto corrido — multi-segmento.
- `longo-explicacao`: 10 ou mais frases com perguntas e exclamações — multi-segmento, conteúdo variado.

**Racional:** o conjunto fixo torna as medições comparáveis entre execuções (mesmas entradas, mesmas condições). Três faixas cobrem o que nunca foi medido: textos médios e longos multi-segmento. Manter o texto de referência como um dos curtos ancora os novos números nos antigos.

**Alternativas consideradas:**
- Textos embutidos no script — rejeitado: editar o conjunto exigiria tocar no código; o JSON é editável sem mudar o script e viaja com o `git pull`.
- Gerar textos aleatórios a cada execução — rejeitado: impede a comparação entre execuções; a reprodutibilidade exige entradas fixas.
- Medir só com áudios gravados (WAV) — rejeitado: o caminho medido é o do `/synthesize` (texto → Edge TTS → RVC), que é o caminho real do aplicativo; áudio gravado mediria outro caminho.

### 3. Duas métricas por entrada: tempo total e tempo RVC

**Decisão:** para cada texto, o script registra `total_seconds` (tempo de parede medido com `time.monotonic()` ao redor da requisição HTTP — inclui Edge TTS, segmentação, conversão e rede local) e `rvc_seconds` (lido do cabeçalho `X-Koinonia-RVC-Seconds`, quando a conversão acontece), além de `rvc_segments` (`X-Koinonia-RVC-Segments`), `rvc_status` (`X-Koinonia-RVC`), `audio_bytes` (tamanho do corpo da resposta) e `http_status`. Se a resposta não trouxer os cabeçalhos RVC (sem conversão), `rvc_seconds` e `rvc_segments` são `null` e o `rvc_status` explica o motivo — nunca inventados.

**Racional:** o tempo total é o que o usuário percebe; o tempo RVC isola a conversão (o que esta change valida) do Edge TTS, que depende de rede. As verificações anteriores já registram os dois números quando disponíveis (ex.: total 7,36 s com RVC 6,27 s), e o script padroniza isso.

**Alternativas consideradas:**
- Medir só o tempo total — rejeitado: não isola a conversão RVC, que é o objeto da validação; uma lentidão do Edge TTS pareceria lentidão do RVC.
- Medir só o tempo RVC — rejeitado: perde a comparabilidade com as medições anteriores, que registram o total.
- Ler a duração do log `koinonia.rvc` — rejeitado: exigiria acesso ao log do servidor e correlação manual com as requisições; o cabeçalho já traz a duração por resposta.

### 4. Fria = primeira conversão após reiniciar o backend

**Decisão:** o procedimento de medição (tarefa 3.1) reinicia o backend imediatamente antes de rodar o script; a primeira medição da execução é rotulada como fria (`cold: true`) e as demais como aquecidas (`cold: false`). O script registra a ordem de execução e o rótulo, mas não reinicia nada sozinho. O modelo já é pré-carregado no lifespan do backend, então "fria" significa primeira conversão após a subida — não carregamento do modelo.

**Racional:** a distinção fria/aquecida é um dos objetivos declarados do roteiro, e a única forma honesta de garantir uma primeira conversão é reiniciar o backend antes de medir. O script não pode reiniciar o backend sozinho (ele roda fora do processo do servidor); o procedimento documentado cobre isso.

**Alternativas consideradas:**
- Script reiniciando o backend — rejeitado: o script não tem controle sobre o processo do servidor e não deve assumir como ele foi iniciado.
- Medir a fria separadamente, numa execução própria — rejeitado: complica o procedimento sem ganho; a primeira medição da execução já é a fria, bastando reiniciar antes.

### 5. Resultados em JSON, com resumo legível no terminal

**Decisão:** o script grava `benchmark-results-<AAAAMMDD-HHMMSS>.json` no diretório de trabalho (ou o caminho dado por `--output`), com: `started_at`, `base_url`, `provider`, `model`, `segment_seconds` (valor passado por `--segment-seconds`, padrão 10 — o padrão do backend; registrado para documentar a condição da medição) e `measurements` (lista com `id`, `label`, `text`, `text_chars`, `cold`, `total_seconds`, `rvc_seconds`, `rvc_segments`, `rvc_status`, `audio_bytes`, `http_status`). Também imprime uma tabela-resumo no terminal (id, total, RVC, segmentos, status). O áudio das respostas não é salvo (só o tamanho em bytes) — não versionar nem acumular gravações.

**Racional:** o JSON é o registro arquivável e comparável entre execuções; a tabela no terminal dá o feedback imediato. Não salvar o áudio evita acumular arquivos e respeita a regra de não versionar voz.

**Alternativas consideradas:**
- Salvar os áudios das medições — rejeitado: acumula arquivos de voz sem uso; o tamanho em bytes basta para caracterizar a saída.
- Registrar só no terminal — rejeitado: os números se perderiam no chat, como aconteceu nas verificações manuais; o arquivo JSON é o registro.

### 6. Testes com HTTP falso, sem rede e sem serviços reais

**Decisão:** `apps/api/tests/test_benchmark.py` carrega o script por caminho (importlib, sem empacotá-lo) e testa as funções puras e o fluxo com `urllib.request.urlopen` falso: cálculo do tempo total a partir de um relógio falso, leitura dos cabeçalhos RVC, rótulo frio/aquecido por ordem de execução, gravação do JSON e a tabela-resumo. Nenhum teste faz HTTP real nem chama OpenAI, Whisper, Edge TTS ou Applio.

**Racional:** o script é uma ferramenta de medição; o que é testável sem o modelo real é a lógica de medição e registro. A medição real é a tarefa 3.1 no Fedora.

**Alternativas consideradas:**
- Testar o script contra um backend de verdade — rejeitado: exigiria o modelo real e o Applio na VM; os testes precisam rodar aqui.
- Não testar o script ("é só uma ferramenta") — rejeitado: a lógica de medição e registro é o coração da change; sem testes, um erro nela corromperia os números sem ninguém notar.
