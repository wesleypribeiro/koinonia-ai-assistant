# Design — voice-provider-selection

## Context

Ver `proposal.md` — Why. Estado atual: `rvc-provider-local` e `dotenv-e-rvc-cwd` arquivadas em 2026-12-08, verificadas no Fedora com `rvc.available: true` e `POST /synthesize` retornando `X-Koinonia-RVC: converted` (2ª chamada em 5,76 s, tempo total incluindo Edge TTS). O provedor Colab foi removido do desenvolvimento (commit `659bf34`). O backend já mede a duração de cada conversão RVC no log (`koinonia.rvc`) e o motor já pré-carrega o modelo no lifespan; o frontend atual reproduz a resposta inteira de uma só vez e não mostra nenhum estado do provedor. A fundação proíbe modificar permanentemente a instalação do Applio e versionar modelos, voz e gravações.

## Goals / Non-Goals

**Goals:**

- Quem usa o aplicativo vê, na página inicial, se a voz personalizada está ativa, qual modelo está carregado e por que ela está indisponível quando não está.
- Respostas longas começam a tocar antes da síntese completa: o primeiro trecho é reproduzido assim que fica pronto.
- Cada trecho reproduzido mostra sua latência medida (navegador) e a duração RVC informada pelo backend, quando disponível.
- Falha ou indisponibilidade do provedor nunca apaga a conversa nem o histórico; o aviso é explícito e o áudio original continua tocando.
- Nenhuma mudança de contrato que quebre o comportamento atual: sem provedor, tudo funciona como hoje.

**Non-Goals:**

- Provedor Colab (removido do desenvolvimento) ou qualquer seleção entre múltiplos provedores.
- Interface JARVIS, esfera animada e modo tela cheia.
- Validação formal de benchmarks com entradas diferentes.
- Treinamento ou exportação de novos modelos RVC.
- Streaming de áudio em tempo real (WebSocket ou SSE): a segmentação é por requisições HTTP sequenciais, uma por trecho.
- Qualquer modificação na instalação do Applio (código, dados ou ambiente Python dele).

## Decisions

### 1. Tela de status do provedor como componente próprio, com uma consulta ao carregar e atualização manual

**Decisão:** novo componente `ProviderStatus` em `apps/web/components/ProviderStatus.tsx`, renderizado na página inicial acima da conversa. Ele consulta o `GET /health` uma vez ao montar (nova função `fetchHealthStatus` em `lib/api.ts`, com validação leve do corpo) e exibe: nome do provedor (`rvc-local`), modelo carregado (ou "nenhum modelo carregado"), disponibilidade e o motivo explícito quando indisponível. Um botão "Atualizar" refaz a consulta. Sem polling automático.

**Racional:** o estado do provedor só muda quando o backend reinicia ou a configuração muda — polling seria tráfego sem necessidade demonstrada. O botão manual cobre o caso de Wesley reiniciar o backend e querer ver o estado novo. O componente é separado da conversa para não misturar responsabilidades.

**Alternativas consideradas:**
- Polling a cada N segundos — rejeitado: o estado muda raramente; polling adiciona requisições contínuas sem benefício.
- Mostrar o status dentro do `ChatConversation` — rejeitado: mistura a orquestração da conversa com a exibição de estado do provedor; um componente próprio é testável isoladamente.

### 2. Campos `rvc.provider` e `rvc.model` aditivos no `/health`, a partir do provedor já carregado

**Decisão:** `RVCHealthStatus` ganha os campos opcionais `provider: str | None = None` (nome do provedor, `rvc-local`, quando há provedor configurado) e `model: str | None = None`, preenchido em `get_health_status` com `provider.engine.model_name` quando o provedor está disponível. Sem provedor ou com provedor indisponível, o campo `model` é `null`.

**Racional:** o nome do modelo já existe no motor (`PersistentRVCEngine.model_name`, o stem do `.pth`); expô-lo é só leitura, sem lógica nova. Campo aditivo não quebra o contrato atual do `/health`.

**Alternativas consideradas:**
- Novo endpoint `GET /provider` — rejeitado: o `/health` já é o lugar onde o estado do provedor vive; um endpoint novo duplicaria o contrato para um único campo.

### 3. Segmentação do áudio no backend, com a biblioteca padrão, antes da conversão

**Decisão:** novo serviço `app/services/audio_segments.py` com duas funções puras, usando o módulo `wave` da biblioteca padrão: `split_wav(wav_bytes, max_seconds)` divide o WAV 16 kHz mono em trechos de no máximo `RVC_SEGMENT_SECONDS` segundos (padrão 10, configurável por ambiente, validado entre 1 e 60 no `config.py`), e `concatenate_wav(chunks)` junta os WAVs resultantes em um só WAV com os mesmos parâmetros. O `process_synthesized_audio` passa a: decodificar o MP3 uma vez, dividir, converter cada trecho com o provedor (cada conversão registra sua duração real), concatenar e devolver o WAV. Sem provedor, ou com o provedor indisponível, o comportamento não muda — o áudio original é devolvido sem segmentação. O resultado carrega `segments` (quantidade de trechos), `segment_durations_seconds` (duração medida de cada conversão) e `total_rvc_seconds` (soma), e o `/synthesize` expõe `X-Koinonia-RVC-Segments` e `X-Koinonia-RVC-Seconds` (2 casas decimais) quando a conversão acontece.

**Racional:** dividir antes da conversão limita cada chamada ao `VoiceConverter` — o caminho lento da inferência — e produz durações por trecho, que alimentam os indicadores de latência. A divisão e a concatenação com a biblioteca padrão não criam dependência nova e não tocam no Applio. O contrato do endpoint não muda: continua um único áudio por requisição, com dois cabeçalhos informativos a mais.

**Alternativas consideradas:**
- Segmentar só o texto no frontend e não tocar no backend — rejeitado: o endpoint continuaria lento e sem limite por chamada quando acionado com texto longo diretamente (curl ou clientes futuros); a segmentação no pipeline protege o endpoint e dá as durações por trecho.
- Segmentar o MP3 antes de decodificar — rejeitado: cortar MP3 no meio corrompe quadros; o corte correto é no WAV decodificado, onde os frames são independentes.
- Retornar os trechos em respostas separadas (streaming) — rejeitado: exigiria SSE ou WebSocket e mudaria o contrato do endpoint; fora do escopo desta change.

### 4. Reprodução segmentada no frontend por frases, com síntese sequencial por trecho

**Decisão:** novo módulo `apps/web/lib/sentences.ts` com `splitReplyIntoSegments(text, maxChars = 200)`: divide a resposta em frases (fronteiras `.`, `!`, `?`, `…` e quebras de linha), agrupa frases curtas até o limite de caracteres e nunca corta uma frase no meio — uma frase única maior que o limite é dividida na fronteira de palavra mais próxima. O `ChatConversation.playReplyAudio` passa a, para cada trecho: medir o tempo com `performance.now()` ao redor do `synthesizeSpeech`, reproduzir o áudio do trecho e aguardar o fim da reprodução antes do trecho seguinte. O status passa a mostrar o progresso ("Falando (parte 1 de 3)…"). O `synthesizeSpeech` em `lib/api.ts` passa a devolver os metadados da resposta (`SynthesisAudio`: blob, `rvcStatus`, `segments`, `rvcSeconds`) lidos dos cabeçalhos `X-Koinonia-RVC`, `X-Koinonia-RVC-Segments` e `X-Koinonia-RVC-Seconds`.

**Racional:** a latência percebida é o tempo até o primeiro som. Com trechos de até ~200 caracteres, o primeiro trecho fica pronto em uma fração do tempo da resposta inteira, e os demais são sintetizados enquanto o anterior toca. A divisão por frase preserva a entonação do Edge TTS em cada trecho (cortar no meio da frase degradaria a prosódia). Medir no navegador com `performance.now()` dá a latência real observada, sem inventar nada.

**Alternativas consideradas:**
- Reproduzir todos os trechos em paralelo e enfileirar — rejeitado: sintetizar tudo de uma vez anula o ganho de latência percebida; a sequência "sintetizar → tocar → próximo" é o que faz o primeiro som sair cedo.
- Dividir por tamanho fixo de caracteres, sem respeitar frases — rejeitado: corta frases no meio e degrada a entonação da síntese.
- Manter uma única síntese e só exibir a latência total — rejeitado: não reduz a latência percebida, que é o objetivo da change.

### 5. Indicadores de latência com valores medidos, nunca estimados

**Decisão:** a cada trecho reproduzido, a interface mostra uma linha de latência, por exemplo "Parte 1 de 3 · síntese 2,4 s · RVC 1,8 s (1 segmento)". O tempo de síntese é medido no navegador (`performance.now()` ao redor da requisição); a duração RVC vem do cabeçalho `X-Koinonia-RVC-Seconds`. Quando o backend não informa a duração (áudio original, sem conversão), a linha mostra só o tempo de síntese. Valores são formatados com uma casa decimal.

**Racional:** o usuário pediu indicadores de latência como critério observável; valores medidos nos dois lados (navegador e backend) são os únicos honestos. Mostrar a duração RVC separada da síntese deixa claro onde o tempo vai.

**Alternativas consideradas:**
- Mostrar só a latência total — rejeitado: esconde a divisão entre síntese e conversão, que é justamente o que a segmentação otimiza.
- Estimar a latência a partir dos benchmarks antigos — rejeitado: violaria a regra de não inventar resultados.

### 6. Aviso de voz personalizada indisponível sem apagar a conversa

**Decisão:** quando a síntese volta com `rvcStatus` igual a `unavailable` ou `disabled`, o `ChatConversation` exibe um aviso âmbar ("Voz personalizada indisponível no momento — usando a voz padrão.") e reproduz o áudio original normalmente. A falha de um trecho (erro HTTP) mantém o comportamento atual: aviso de voz indisponível e a resposta em texto permanece visível; os trechos seguintes não são tentados. A tela de status mostra o motivo explícito do `/health` quando o provedor está indisponível.

**Racional:** o backend já devolve o áudio original quando o provedor falha — o frontend só precisa dizer isso com clareza, em vez de silêncio. Nada aqui apaga mensagens: a regra de "erro não apaga a conversa" já existe e é preservada.

**Alternativas consideradas:**
- Interromper a conversa com erro quando o provedor falha — rejeitado: o áudio original está disponível e a conversa não depende da voz personalizada.
- Silenciar o aviso e tocar a voz padrão sem dizer nada — rejeitado: é o comportamento atual e o motivo desta change; o usuário precisa saber por que a voz mudou.

### 7. Pré-carregamento: verificado, sem lógica nova

**Decisão:** nenhuma lógica nova de pré-carregamento. Verificado no código: o lifespan do FastAPI cria o provedor e pré-carrega o modelo (`build_local_rvc_provider` + `engine.load()`, idempotente), e o motor é reutilizado entre conversões sem novo processo. O que esta change adiciona é só a visibilidade: o modelo carregado aparece no `/health` (decisão 2) e na tela de status (decisão 1).

**Racional:** duplicar o pré-carregamento seria overengineering; o requisito já é atendido pela `motor-rvc-persistente`.

### 8. Testes com mocks, sem Applio real

**Decisão:** backend — testes de `split_wav`/`concatenate_wav` com WAVs gerados em memória (sem ffmpeg, sem Applio); testes do pipeline com provedor falso que devolve WAVs conhecidos e registra as durações; testes do `/synthesize` com `synthesize_speech` falso, verificando os novos cabeçalhos; testes do `/health` com provedor falso, verificando o campo `model`. Frontend — testes de `splitReplyIntoSegments` com casos de fronteira (frases curtas, frase longa, texto sem pontuação); testes de `synthesizeSpeech` com `fetch` falso, verificando a leitura dos cabeçalhos; testes do `ProviderStatus` com `fetch` falso (disponível, indisponível com motivo, backend fora do ar); testes do `ChatConversation` com `fetch` falso, verificando que a reprodução segmentada chama a síntese por trecho e que uma falha de síntese mantém as mensagens visíveis.

**Racional:** segue o padrão de testes já usado nas changes anteriores e mantém a suíte executável nesta VM.

## Risks / Trade-offs

- **A divisão por frase pode produzir trechos desiguais** → Mitigação: o limite de 200 caracteres agrupa frases curtas; uma frase muito longa é dividida na fronteira de palavra. O pior caso é um trecho longo isolado, que se comporta como hoje (uma única síntese).
- **A segmentação no backend adiciona uma decodificação por conversão** → Mitigação: a decodificação já existia (MP3 → WAV) e continua acontecendo uma só vez por conversão; a divisão e a concatenação são operações baratas em memória. A duração total medida continua sendo registrada.
- **A concatenação de WAVs pode introduzir cliques nas junções** → Mitigação: os trechos são cortados em fronteiras de frame do WAV decodificado; um clique eventual é um artefato menor que o ganho de latência, e a validação no Fedora (tarefa 3.1) inclui ouvir o áudio concatenado.
- **O `ProviderStatus` pode mostrar estado desatualizado se o backend reiniciar** → Mitigação: o botão "Atualizar" refaz a consulta; o estado não é crítico para a conversa, que funciona com ou sem o provedor.
- **Dois níveis de segmentação (texto no frontend, áudio no backend) podem parecer redundantes** → Mitigação: têm papéis distintos — o frontend reduz a latência percebida, o backend limita cada chamada ao conversor e protege o endpoint quando acionado diretamente com texto longo.

## Migration Plan

Não há migração de dados. Rollback é reverter os dois commits desta change: a interface volta a reproduzir a resposta inteira de uma só vez, sem tela de status, e o `/synthesize` volta a converter o áudio inteiro sem segmentação.

## Open Questions

- Nenhuma. O comportamento do provedor local, as durações medidas e o formato dos cabeçalhos foram observados nas verificações reais no Fedora; a re-verificação no Fedora após o `git pull` confirma a tela de status, a segmentação e os indicadores com o modelo real.
