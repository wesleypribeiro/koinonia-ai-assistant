# Proposal — benchmark-validation

## Why

Todos os tempos de conversão medidos até agora usam o mesmo áudio curto repetido — o texto "Olá, eu sou a Koinonia, sua assistente pessoal." (~5 s de áudio, 1 segmento):

1. **Os benchmarks originais são de uma única entrada.** Wesley mediu, no Fedora (CPU, 4 threads), primeira conversão 18,34 s e média aquecida 5,40 s, repetindo o mesmo áudio. Não sabemos como o tempo se comporta com textos mais longos, com vários segmentos ou com conteúdos fonéticos diferentes.
2. **As verificações posteriores mediram o mesmo texto curto.** Verificação 3.4 (total incluindo Edge TTS): 8,27 s / 5,87 s. Verificação 3.1: 64,75 s (anômala — edição de vídeo em segundo plano) / 5,76 s. `voice-provider-selection`: total 7,36 s (RVC 6,27 s) / total 5,59 s (RVC 4,61 s), sempre com 1 segmento. O comportamento com áudios longos e multi-segmento nunca foi medido.
3. **Não há ferramental para medir.** Cada verificação até agora foi manual (`time curl` + leitura dos cabeçalhos). Não existe um conjunto fixo de entradas variadas nem um registro padronizado dos resultados — cada medição é feita de um jeito e os números ficam espalhados no chat.

O provedor Colab foi removido do desenvolvimento em 2026-12-08 (commit `659bf34`): esta change valida SÓ o provedor local. Os números do Colab (primeira 8,01 s; média aquecida 0,34 s, NVIDIA T4) permanecem apenas como referência histórica e não serão validados.

## What Changes

- **Nova spec `validacao-benchmark`**: metodologia de medição com entradas variadas, distinção entre primeira conversão (fria) e conversões aquecidas, métricas medidas (tempo total e tempo RVC) e registro dos resultados em arquivo JSON, sem inventar valores.
- **Script de medição `apps/api/scripts/benchmark_synthesize.py` (somente biblioteca padrão)**: contra um backend já rodando, lê o `/health` (registra provedor e modelo), chama o `POST /synthesize` para cada texto do conjunto, mede o tempo total de parede, lê os cabeçalhos `X-Koinonia-RVC-Segments` e `X-Koinonia-RVC-Seconds`, registra o tamanho do áudio e o status RVC, grava os resultados num arquivo JSON e imprime um resumo legível no terminal.
- **Conjunto fixo de entradas `apps/api/scripts/benchmark_texts.json`**: 6 textos em português brasileiro, de conteúdos diferentes — 2 curtos (1 frase), 2 médios (3 a 5 frases) e 2 longos (10 ou mais frases, multi-segmento). O conjunto é fixo para que as medições sejam comparáveis entre execuções.
- **Primeira conversão (fria) vs aquecidas**: o procedimento de medição reinicia o backend antes da execução; a primeira medição da execução é a fria (primeira conversão após a subida — o modelo já é pré-carregado no lifespan, então "fria" aqui significa primeira conversão, não carregamento do modelo). As demais são aquecidas.
- **Nenhuma mudança no backend nem no frontend**: o script usa o `POST /synthesize` e o `GET /health` existentes; nenhuma dependência nova; nenhum endpoint novo.
- Testes automatizados com HTTP falso para o script — nenhum teste SHALL exigir o modelo real, a instalação do Applio, uma GPU ou rede.
- Documentação atualizada: o `README.md` passa a descrever o conjunto de entradas, o script e o procedimento de medição.

## Capabilities

### New Capabilities

- `validacao-benchmark`: metodologia de medição com entradas variadas, primeira conversão (fria) vs conversões aquecidas, métricas medidas (tempo total e tempo RVC) e registro dos resultados em JSON.

### Modified Capabilities

- Nenhuma spec existente muda. As specs `sintese-fala` (cabeçalhos de segmentos e duração) e `provedor-rvc-local` (`/health` com provedor e modelo) já fornecem tudo o que a medição precisa.

## Impact

- **Código alterado:** `apps/api/scripts/benchmark_synthesize.py` (novo, somente biblioteca padrão), `apps/api/scripts/benchmark_texts.json` (novo, 6 textos), `apps/api/tests/test_benchmark.py` (novo, HTTP falso). Nenhuma alteração em `apps/api/app/` nem em `apps/web/`.
- **Dependências novas:** nenhuma.
- **Sistemas afetados:** nenhum em produção — o script só lê o `/health` e chama o `/synthesize` de um backend já rodando; a medição real acontece no Fedora, fora deste repositório.
- **Pré-requisitos para a aplicação:** backend rodando no Fedora a partir de `apps/api` com o `.env`, modelo de exemplo configurado (o mesmo das verificações anteriores). A medição real é a tarefa 3.1, feita por Wesley no Fedora — sem ela, esta change não é arquivada.

## Nota sobre aprovação

Wesley dispensou a aprovação e pediu para seguir direto ("pode começar direto" e "vamos seguir para o próximo passo"). A proposta, o design, as tasks e os deltas de spec foram escritos antes do código de implementação, como exige o SDD, mas a implementação começa sem esperar aprovação.

## Impacto da não aprovação

Não aplicável — a aprovação foi dispensada por Wesley. Sem esta change, os benchmarks continuariam baseados num único áudio curto repetido, sem ferramental para medir entradas diferentes e sem registro padronizado dos resultados.
