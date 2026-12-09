# Koinonia AI Assistant

Assistente pessoal de inteligência artificial com voz personalizada, treinada com um modelo RVC no Applio. O objetivo inicial é produzir um Reels para as redes sociais da Koinonia Dev, demonstrando capacidades de desenvolvimento de software e inteligência artificial.

> Estado atual: **núcleo de conversa por voz e texto** (change OpenSpec `voice-conversation-core`, sobre a fundação `project-foundation`, já arquivada) **+ provedor RVC local** (change OpenSpec `rvc-provider-local`, arquivada em 2026-12-08) **+ seleção de provedor de voz** (change OpenSpec `voice-provider-selection`, arquivada em 2026-12-08) **+ interface JARVIS** (change OpenSpec `jarvis-interface`, arquivada em 2026-12-09) **+ modo de gravação para o Reels** (change OpenSpec `reels-recording`, implementada em 2026-12-09, aguardando verificação num navegador real e no celular) **+ provedor RVC no Colab** (change OpenSpec `rvc-provider-colab`, implementada em 2026-12-09, aguardando verificação com o Colab real) **+ avatar 3D da Lili e renome para Lili AI** (change OpenSpec `avatar-lili`, implementada em 2026-12-09, aguardando verificação num navegador real). Funciona: conversa por texto com o LLM, transcrição de voz (Whisper API) e síntese de fala em português brasileiro (Edge TTS), com histórico durante a sessão. Quando o modelo RVC está configurado, o áudio da síntese é convertido com a voz personalizada; sem modelo, a síntese original continua audível. A página inicial é um console escuro estilo JARVIS com o avatar 3D da Lili que reage ao áudio real (com fallback para a esfera animada quando o modelo não está disponível), faixa de status do provedor (nome, modelo carregado e disponibilidade), histórico da sessão visível e modo tela cheia; as respostas longas são reproduzidas em trechos por frase, com indicadores de latência, e a conversão RVC é segmentada no backend. Verificação de ponta a ponta com o modelo real concluída no Fedora em 2026-12-08 (ver "Voz personalizada (RVC local)"). O modo de gravação para o Reels está descrito na seção "Modo de gravação (Reels)" abaixo.

## Pré-requisitos

| Ferramenta | Versão usada nesta fundação |
| --- | --- |
| Node.js | 24.22.1 |
| npm | 10.9.4 |
| Python | 3.12.3 |

## Instalação

```bash
# Frontend
cd apps/web
npm ci

# Backend
cd ../api
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

## Configuração

Copie os exemplos e preencha localmente. Nunca versione valores reais.

```bash
cp apps/web/.env.example apps/web/.env.local
cp apps/api/.env.example apps/api/.env
```

| Variável | Onde | Obrigatória | Descrição |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `apps/web` | Não (padrão: `http://localhost:8000`) | URL base do backend |
| `APP_ENV` | `apps/api` | Sim (`development` \| `test` \| `production`) | Ambiente de execução |
| `API_HOST` | `apps/api` | Não (padrão: `127.0.0.1`) | Host do backend |
| `API_PORT` | `apps/api` | Não (padrão: `8000`) | Porta do backend |
| `LOG_LEVEL` | `apps/api` | Não (padrão: `info`) | Nível de log |
| `OPENAI_API_KEY` | `apps/api` | Sim, para conversar (sem ela, o serviço sobe, mas `POST /chat` e `POST /transcribe` respondem HTTP 503) | Chave da OpenAI API (LLM + Whisper), somente no backend |
| `OPENAI_MODEL` | `apps/api` | Não (padrão: `gpt-4o-mini`) | Modelo do LLM |
| `OPENAI_TRANSCRIBE_MODEL` | `apps/api` | Não (padrão: `whisper-1`) | Modelo de transcrição |
| `SYSTEM_PROMPT` | `apps/api` | Não (padrão: Lili, assistente pessoal da Koinonia Dev, em pt-BR — ver `apps/api/app/config.py`) | Personalidade da assistente |
| `TTS_VOICE` | `apps/api` | Não (padrão: `pt-BR-FranciscaNeural`) | Voz do Edge TTS (pt-BR) |
| `MAX_AUDIO_BYTES` | `apps/api` | Não (padrão: `10485760`, 10 MB) | Tamanho máximo do áudio de transcrição |
| `MAX_HISTORY_MESSAGES` | `apps/api` | Não (padrão: `40`) | Máximo de mensagens de histórico por requisição de chat |
| `MAX_CHAT_MESSAGE_CHARS` | `apps/api` | Não (padrão: `4000`) | Tamanho máximo de uma mensagem de chat |
| `MAX_SYNTHESIS_CHARS` | `apps/api` | Não (padrão: `5000`) | Tamanho máximo do texto de síntese |
| `RVC_MODEL_PATH` | `apps/api` | Não (sem ele, o RVC fica indisponível) | Caminho do arquivo `.pth` do modelo RVC autorizado, fora do repositório |
| `RVC_INDEX_PATH` | `apps/api` | Não (sem ele, o RVC fica indisponível) | Caminho do arquivo `.index` do modelo RVC autorizado, fora do repositório |
| `RVC_APPLIO_PATH` | `apps/api` | Não (obrigatório para converter) | Diretório do código-fonte do Applio (o que contém `rvc/infer/infer.py`) |
| `RVC_F0_METHOD` | `apps/api` | Não (padrão: `rmvpe`) | Método de extração de F0 (`pm`, `harvest`, `dio`, `crepe`, `rmvpe`, `fcpe`, `rmvpe+`) |
| `RVC_PITCH_SHIFT` | `apps/api` | Não (padrão: `0`) | Transposição em semitons (-12 a 12) |
| `RVC_INDEX_RATE` | `apps/api` | Não (padrão: `0.75`) | Taxa de uso do índice (0.0 a 1.0) |
| `RVC_RMS_MIX_RATE` | `apps/api` | Não (padrão: `1`) | Taxa de mistura RMS — `volume_envelope` do Applio (0.0 a 1.0) |
| `RVC_PROTECT` | `apps/api` | Não (padrão: `0.5`) | Proteção de consoantes sonoras (0.0 a 0.5) |
| `RVC_FILTER_RADIUS` | `apps/api` | Não (padrão: `3`) | Raio do filtro de suavização (0 a 7) |
| `RVC_SEGMENT_SECONDS` | `apps/api` | Não (padrão: `10`, válido de 1 a 60) | Duração máxima de cada segmento da conversão RVC, em segundos; áudios longos são divididos em trechos antes da conversão e concatenados depois |
| `RVC_PROVIDER` | `apps/api` | Não (padrão: `rvc-local`) | Provedor principal de conversão RVC: `rvc-local` ou `rvc-colab`; o outro vira o fallback automático |
| `RVC_COLAB_ENDPOINT_URL` | `apps/api` | Não | URL completa do endpoint de conversão do notebook no Colab, informada manualmente a cada sessão; sem ela, o provedor Colab fica indisponível |
| `RVC_COLAB_TOKEN` | `apps/api` | Não | Token Bearer opcional do endpoint do Colab (nunca versionado) |
| `RVC_COLAB_MODEL_NAME` | `apps/api` | Não | Nome do modelo em execução no Colab, só para exibição no `/health` e na faixa de status |
| `RVC_COLAB_TIMEOUT_SECONDS` | `apps/api` | Não (padrão: `60`, válido de 5 a 300) | Timeout de cada chamada HTTP ao endpoint do Colab, em segundos |

Sem `APP_ENV`, o backend não inicia e falha com `RuntimeError` identificando a variável ausente. Valores de parâmetros RVC fora do intervalo também falham na inicialização com `RuntimeError` explícito.

## Voz personalizada (RVC local)

O áudio da síntese passa pelo ponto de extensão (`apps/api/app/services/audio_pipeline.py`) e, quando o provedor RVC local está configurado e disponível, é convertido com o modelo autorizado antes da reprodução. O motor de inferência é persistente: vive no processo do backend, o modelo é pré-carregado na inicialização e nenhuma conversão inicia um novo processo Python. Cada conversão registra sua duração real no log (`koinonia.rvc`).

**Pré-requisitos para a aplicação (no Fedora):**

- Instalação do Applio com o código-fonte acessível (o `RVC_APPLIO_PATH` é o diretório que contém `rvc/infer/infer.py`, não a pasta de dados `~/.config/Applio`). Localizar com: `find ~ -maxdepth 4 -path "*rvc/infer/infer.py" 2>/dev/null`
- Arquivos `.pth` e `.index` do modelo autorizado, configurados por ambiente (nunca copiados para o repositório). Modelo de exemplo: `Eric_Cartman_PTBR` — a voz final será a da esposa do Wesley, ainda a ser treinada; quando estiver pronta, basta trocar os caminhos.
- **ffmpeg** instalado (decodifica o MP3 da síntese para o WAV 16 kHz mono que a inferência espera).
- O backend precisa rodar em um ambiente Python com as dependências do Applio (torch, librosa, soundfile etc.) — na prática, o ambiente Python do Applio. O adaptador (`ApplioInferenceBackend`) importa o `VoiceConverter` do Applio somente por leitura e verifica a assinatura de `convert_audio` em tempo de carga; se a versão instalada diferir da investigada, o provedor fica indisponível com erro explícito. Detalhes em `openspec/changes/archive/2026-12-08-rvc-provider-local/INVESTIGATION.md`.
- Áudio de teste: `/home/wesleypribeiro/benchmark-rvc/entrada.wav` (grafia confirmada pelo Wesley em 2026-12-08).

**Comportamento de fallback:** sem modelo configurado, ou com arquivos ausentes, o backend sobe normalmente, `GET /health` mostra `rvc.available: false` com o motivo, e `POST /synthesize` devolve o áudio original da síntese com o cabeçalho `X-Koinonia-RVC: unavailable` (ou `disabled`). Com o RVC ativo, a resposta é WAV e o cabeçalho é `X-Koinonia-RVC: converted`. Desativar o RVC é só remover as variáveis `RVC_*` da configuração.

**Provedor Colab (experimental, change `rvc-provider-colab`, implementada e verificada em 2026-12-09):** o Colab pode ser o provedor principal (`RVC_PROVIDER=rvc-colab`), com o local como fallback automático. O backend chama por HTTP o endpoint de conversão de um notebook no Colab (o mesmo Applio usado no treino da voz da esposa), cuja URL completa vai em `RVC_COLAB_ENDPOINT_URL`, informada manualmente a cada sessão. Se o Colab falhar ou estiver indisponível, o pipeline tenta o local na mesma requisição; depois de uma falha, o Colab fica indisponível até o reinício do backend. O `GET /health` expõe o provedor ativo (`rvc.provider`), o modelo ativo (`rvc.model`) e, quando o fallback está ativo, o motivo (`rvc.fallback_reason`), exibido na faixa de status. O provedor Colab é **experimental**: não há automação para iniciar, manter viva ou reiniciar a sessão do Colab, nem túnel automático — quando a sessão termina, o local assume. O notebook do endpoint é `openspec/changes/archive/2026-12-09-rvc-provider-colab/koinonia-rvc-colab.ipynb` (abre no Colab por upload ou pelo GitHub). Detalhes do contrato do endpoint e do fluxo manual em `openspec/changes/archive/2026-12-09-rvc-provider-colab/COLAB_SETUP.md`. A verificação com o Colab real (tarefa 3.4) foi concluída em 2026-12-09: endpoint HTTP 200 com WAV, `GET /health` com `rvc.provider: rvc-colab` e benchmark com os 6 textos fixos — ver a seção Benchmarks.

**Tela de status, segmentação e latência (change `voice-provider-selection`):** a página inicial exibe o status do provedor de voz — nome (`rvc-local`), modelo carregado e disponibilidade, com o motivo explícito quando indisponível — consultando o `GET /health` (campos `rvc.provider` e `rvc.model`), com botão de atualização manual. Áudios longos da síntese são divididos em trechos de no máximo `RVC_SEGMENT_SECONDS` segundos antes da conversão RVC e concatenados em um único WAV; a resposta do `POST /synthesize` informa `X-Koinonia-RVC-Segments` (quantidade de trechos) e `X-Koinonia-RVC-Seconds` (duração total medida da conversão). No navegador, a resposta do LLM é dividida em frases e cada trecho é sintetizado e reproduzido em sequência — o primeiro trecho começa a tocar sem esperar a resposta inteira, e o texto de cada trecho é revelado no histórico quando o áudio dele começa a tocar — com o indicador de latência de cada trecho (tempo de síntese medido no navegador e duração RVC do backend). Se a síntese ou a reprodução de um trecho falhar, o texto restante é revelado mesmo assim. Quando o áudio volta com a voz padrão porque o provedor está indisponível, a interface avisa e a conversa continua intacta.

**Verificação de ponta a ponta no Fedora (2026-12-08, tarefa 3.4):** com o modelo de exemplo `Eric_Cartman_PTBR`, `GET /health` retornou `rvc.available: true` e `POST /synthesize` retornou HTTP 200, cabeçalho `X-Koinonia-RVC: converted`, `audio/wav`, 294444 bytes, nas duas chamadas — 1ª em 8,27 s e 2ª em 5,87 s (tempos totais, incluindo Edge TTS). O áudio foi confirmado com a voz do modelo. Na época, o comando exigia as variáveis inline e a execução a partir da pasta do código do Applio com `--app-dir` (o backend não lia o `.env` e o `VoiceConverter` lê `rvc/configs/48000.json` por caminho relativo).

**Execução no Fedora (fluxo simples, change `dotenv-e-rvc-cwd`):** o backend agora lê o `.env` de `apps/api` e o adaptador executa o Applio a partir do diretório dele, então basta rodar a partir de `apps/api`, com as variáveis no `.env` (copiar de `.env.example` e preencher `RVC_MODEL_PATH`, `RVC_INDEX_PATH` e `RVC_APPLIO_PATH`):

```bash
cd ~/koinonia-ai-assistant/apps/api
~/Documentos/Dione/apps/Applio/env/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

O ambiente Python do Applio precisa ter o `python-dotenv` instalado, pois o `config.py` importa `load_dotenv` na inicialização — sem ele o backend falha com `ModuleNotFoundError: No module named 'dotenv'`. Instalar antes de subir o backend:

```bash
~/Documentos/Dione/apps/Applio/env/bin/python -m pip install "python-dotenv==1.2.4"
```

O ambiente Python do Applio precisa ter `edge-tts==7.4.2`: a versão anterior instalada recusava a conexão com a Microsoft (`403` em `wss://speech.platform.bing.com`), e a atualização resolveu — o env não tem `pip` (é gerenciado pelo `uv`), então a atualização foi feita com `python -m ensurepip --upgrade` seguido de `python -m pip install -U "edge-tts==7.4.2"`, com aval do Wesley.

**Verificação do fluxo simples no Fedora (2026-12-08, tarefa 3.1):** após o `git pull`, o backend subiu a partir de `apps/api` usando somente o `.env`, `GET /health` retornou `rvc.available: true` e `POST /synthesize` retornou HTTP 200 com `X-Koinonia-RVC: converted`, `audio/wav`, 294444 bytes nas duas chamadas — 1ª em 64,75 s e 2ª em 5,76 s (tempos totais, incluindo Edge TTS, medidos com `time curl`). A 1ª chamada foi anômala: um serviço de edição de vídeo rodava em segundo plano consumindo CPU durante a conversão; a 2ª (5,76 s) é consistente com a 2ª chamada da verificação 3.4 (5,87 s).

## Interface JARVIS

A página inicial é um console escuro estilo JARVIS (change `jarvis-interface`): coluna única mobile-first, com o avatar 3D da Lili no centro (com fallback para a esfera animada quando o modelo não está disponível), o estado da conversa e a latência abaixo dele, o histórico da sessão numa área rolável e o compositor fixo embaixo. O status do provedor virou uma faixa compacta no cabeçalho, com o mesmo conteúdo e comportamento de antes.

- **Avatar 3D da Lili (`LiliAvatar`, change `avatar-lili`):** a assistente se chama **Lili AI** — título da página e do console (o projeto e o repo continuam `koinonia-ai-assistant`). Quando o modelo `.glb` está disponível, o avatar ocupa o lugar da esfera, no mesmo lugar e tamanho; a boca segue o nível de áudio por amplitude (blendshape `jawOpen`, ou rotação do osso da mandíbula quando o modelo não traz o blendshape — sem morfologia de boca quando não traz nenhum dos dois), com movimento idle procedural (respiração, piscar, cabeça). Com `prefers-reduced-motion`, o avatar fica estático. Quando o modelo falta ou falha ao carregar, o console volta para a esfera sem erro e sem quebrar a conversa. O modelo é gerado por Wesley no Avaturn (plano Basic gratuito): 2–3 selfies da Lili (frente + lados) no criador web, exportar o `.glb` e salvar em `apps/web/public/avatar/lili.glb` (caminho configurável por `NEXT_PUBLIC_AVATAR_MODEL_URL`). As fotos e o `.glb` nunca entram no repo público — o `.gitignore` ignora `*.glb`, `*.gltf`, `*.fbx` e `*.vrm`. A renderização real ainda precisa ser verificada num navegador com WebGL (tarefa 4.1 da change).
- **Esfera animada (`AudioOrb`):** anéis concêntricos e núcleo ciano cuja escala e brilho seguem o nível de áudio real, medido com Web Audio `AnalyserNode` — do microfone enquanto grava e do elemento de áudio enquanto reproduz a resposta (`apps/web/lib/audio-level.ts`, RMS 0–1 com média móvel exponencial e piso de silêncio). Sem áudio, a esfera fica estática; com `prefers-reduced-motion`, a animação é desativada. A esfera não é animada por temporizador nem por valores inventados. A esfera é o fallback do avatar e continua sendo o que aparece sem o modelo.
- **Histórico da sessão visível:** área rolável dedicada, com rolagem automática para a mensagem mais recente. O comportamento não muda: o histórico vive na memória da sessão e é limpo ao recarregar. Enquanto a resposta ainda não começou a ser revelada, uma bolha da assistente com três pontinhos animados mostra que a assistente está pensando — do envio da mensagem (texto ou voz) até o primeiro trecho começar a tocar; com `prefers-reduced-motion`, os pontos ficam estáticos. A espera também é anunciada pela linha de estado (`role="status"`, "Processando…"), e o indicador em si é `aria-hidden` para não duplicar o anúncio.
- **Modo tela cheia:** botão no cabeçalho alterna a Fullscreen API do navegador (sair com Esc atualiza o botão). O fluxo de gravação é a seção "Modo de gravação (Reels)" abaixo.
- **Acessibilidade:** alvos de toque de no mínimo 44×44 px, foco visível, contraste de texto de no mínimo 4,5:1, rótulos em todos os controles, avisos com `aria-live`, avatar e esfera com descrição acessível do estado e skip link para a conversa.

**Verificação (tarefa 2.1, concluída em 2026-12-09 no navegador real):** faixa de status com provedor `rvc-local` e modelo `Eric_Cartman_PTBR` disponível; conversa por texto e por voz funcionando de ponta a ponta; histórico visível com rolagem; esfera reagindo ao áudio; sincronização texto/áudio com resposta longa (texto revelado frase a frase junto com a voz).

## Modo de gravação (Reels)

A página inicial tem um modo de gravação para o Reels da Koinonia Dev (change `reels-recording`): o botão "Gravar Reels" no cabeçalho ativa um estado dedicado da interface — a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia somem da tela, o título continua visível, aparece o indicador "Gravando" e o console é enquadrado em vídeo vertical 9:16 (largura máxima de 9/16 da altura da viewport, centralizado, com barras pretas laterais). Ativar a gravação entra em tela cheia e desativar sai dela; se a tela cheia falhar, a gravação continua funcionando, e sair da tela cheia pelo Esc não desativa o modo de gravação.

Em modo de gravação, um painel de demonstração aparece acima do compositor, com 5 falas fixas em português brasileiro (apresentação da assistente, capacidades, o que é um modelo de voz RVC, piada curta, curiosidade sobre o espaço); clicar numa fala envia a mensagem pela conversa normal. O modo de gravação não grava vídeo no navegador — só prepara a tela para captura externa (celular ou gravador de tela).

**Verificação (tarefa 2.1): pendente** — gravar um Reels de verdade só pode ser verificado num navegador real e no celular, em formato vertical.

## Benchmarks

A validação dos tempos de conversão usa entradas variadas (change `benchmark-validation`), não só o mesmo áudio curto repetido. O ferramental é o script `apps/api/scripts/benchmark_synthesize.py` (somente biblioteca padrão — roda em qualquer Python 3, sem instalar nada) com o conjunto fixo de `apps/api/scripts/benchmark_texts.json`: 6 textos em português brasileiro, 2 curtos (1 frase), 2 médios (3 a 5 frases) e 2 longos (10 ou mais frases, multi-segmento), incluindo o texto de referência "Olá, eu sou a Koinonia, sua assistente pessoal.".

O script mede, para cada texto, o tempo total de parede (inclui Edge TTS) e o tempo RVC (cabeçalho `X-Koinonia-RVC-Seconds`), mais a quantidade de segmentos, o status RVC e o tamanho do áudio — e grava tudo em `benchmark-results-<AAAAMMDD-HHMMSS>.json`, com um resumo impresso no terminal. O áudio não é salvo.

**Procedimento de medição (no Fedora):** reiniciar o backend a partir de `apps/api` usando somente o `.env` (para que a primeira medição seja a fria) e rodar, com o backend já no ar:

```bash
python3 apps/api/scripts/benchmark_synthesize.py
```

A primeira medição da execução é a fria (primeira conversão após a subida — o modelo já é pré-carregado no lifespan); as demais são aquecidas. Anotar as condições da medição (modelo, `RVC_SEGMENT_SECONDS` vigente, carga em segundo plano se houver).

**Medição com entradas variadas (2026-12-09, Fedora — tarefa 3.1):** modelo `Eric_Cartman_PTBR`, provedor `rvc-local`, segmentos de até 10 s (`RVC_SEGMENT_SECONDS=10`); tempos totais incluindo Edge TTS; arquivo `benchmark-results-20261209-114319.json` (gravado no Fedora). Todos `converted`.

| id | fria | total (s) | RVC (s) | segmentos |
| --- | --- | --- | --- | --- |
| curto-saudacao | sim | 10,27 | 8,75 | 1 |
| curto-pergunta | não | 6,98 | 5,79 | 1 |
| medio-agenda | não | 23,63 | 20,31 | 2 |
| medio-numeros | não | 32,82 | 26,05 | 3 |
| longo-narracao | não | 53,22 | 45,40 | 5 |
| longo-explicacao | não | 56,48 | 47,79 | 4 |

O RVC domina o tempo total; textos longos levam ~50 s no total, mas a reprodução segmentada faz o primeiro trecho tocar antes da síntese completa.

**Medição com o provedor Colab (2026-12-09, tarefa 3.4 da `rvc-provider-colab`):** modelo `Eric_Cartman_PTBR`, provedor `rvc-colab`, segmentos de até 10 s (`RVC_SEGMENT_SECONDS=10`); tempos totais incluindo Edge TTS; arquivo `benchmark-results-20261209-142629.json` (gravado no Fedora). Todos `converted`. Condições registradas junto com os números: GPU efetiva T4; origem da URL do endpoint: túnel ngrok manual (a URL mudou após o restart do ambiente de execução ~11:09 -03 e o `.env` do backend foi atualizado com a nova URL antes da medição); medição às 11:26 -03. O teste do endpoint no Colab, antes do benchmark, retornou HTTP 200, `audio/wav`, 78444 bytes recebidos (32044 enviados), áudio convertido com 39200 frames, 40000 Hz, 1 canal, e conversão em 3,31 s para o segmento de ~1 s (após baixar o `rmvpe.pt`, 181184272 bytes).

| id | fria | total (s) | RVC (s) | segmentos |
| --- | --- | --- | --- | --- |
| curto-saudacao | sim | 5,98 | 4,73 | 1 |
| curto-pergunta | não | 5,01 | 3,96 | 1 |
| medio-agenda | não | 11,62 | 10,08 | 2 |
| medio-numeros | não | 16,71 | 15,17 | 3 |
| longo-narracao | não | 28,93 | 27,24 | 5 |
| longo-explicacao | não | 24,55 | 22,71 | 4 |

Comparação com a medição local acima, mesmos 6 textos: o Colab foi cerca de 2x mais rápido no total (textos longos de ~55 s para ~25-29 s). Essa comparação é uma observação destas duas medições, não uma garantia — as condições diferem (GPU T4 com túnel ngrok contra CPU local).

**Números anteriores (referência, mesmo texto curto repetido):** benchmarks originais de Wesley, CPU Fedora 4 threads, áudio de ~5 s — primeira 18,34 s, média aquecida 5,40 s. Verificação 3.4 (total incluindo Edge TTS): 8,27 s / 5,87 s. Verificação 3.1: 64,75 s (anômala — edição de vídeo em segundo plano) / 5,76 s. `voice-provider-selection`: total 7,36 s (RVC 6,27 s) / total 5,59 s (RVC 4,61 s), sempre com 1 segmento. Os números antigos do Colab (primeira 8,01 s; média aquecida 0,34 s, NVIDIA T4, mesmo áudio repetido) continuam sendo só referência histórica — a medição validada com entradas variadas é a tabela acima.

## Endpoints

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/health` | Estado do serviço, incluindo `rvc: { available, reason, provider, model }` |
| `POST` | `/chat` | `{ message, history }` → `{ reply }` (LLM, sem streaming) |
| `POST` | `/transcribe` | Áudio (`multipart/form-data`, `wav`/`mp3`/`webm`/`ogg`/`m4a`/`mp4`/`flac`, até 10 MB) → `{ text, language: "pt-BR" }` |
| `POST` | `/synthesize` | `{ text }` → áudio MP3 em português brasileiro, ou WAV com a voz RVC quando o provedor local está ativo (cabeçalho `X-Koinonia-RVC: converted \| unavailable \| disabled`; quando convertido, `X-Koinonia-RVC-Segments` e `X-Koinonia-RVC-Seconds` informam os trechos e a duração medida da conversão) |

O fluxo de voz é: gravação no navegador → `POST /transcribe` → `POST /chat` → `POST /synthesize` → reprodução. O áudio da síntese passa por um ponto de extensão explícito (`apps/api/app/services/audio_pipeline.py`), onde a camada RVC converte o áudio com a voz personalizada quando o provedor local está disponível, sem mudar o contrato. Falha em um provedor não apaga a conversa: a resposta em texto continua visível se a voz falhar, e a mensagem do usuário permanece se o LLM falhar.

## Desenvolvimento

```bash
# Terminal 1 — backend (na raiz do projeto)
npm run dev:api

# Terminal 2 — frontend (na raiz do projeto)
npm run dev:web
```

- Frontend: http://localhost:3000
- Backend: http://localhost:8000 — `GET /health` responde `{"status":"ok","service":"koinonia-ai-assistant","environment":"development"}`

## Verificação

Na raiz do projeto:

```bash
npm run typecheck     # TypeScript (frontend)
npm run lint          # ESLint (frontend)
npm run format:check  # Prettier (frontend)
npm run build:web     # build de produção do frontend
```

## Testes

```bash
npm test          # frontend (Vitest) + backend (Pytest)
npm run test:web  # só frontend
npm run test:api  # só backend
```

## Estrutura

```
koinonia-ai-assistant/
├── apps/
│   ├── web/   # Frontend: Next.js (App Router), React, TypeScript, Tailwind CSS
│   └── api/   # Backend: Python, FastAPI
├── openspec/  # Especificações (OpenSpec) e changes
├── ARCHITECTURE.md
└── README.md
```

Detalhes em [ARCHITECTURE.md](ARCHITECTURE.md).

## Segurança

- Chaves de API vivem **somente no backend**, por variável de ambiente. O frontend não contém, exibe ou envia chaves.
- `.env`, credenciais, modelos RVC (`*.pth`, `*.index`), arquivos de voz e gravações são ignorados pelo Git (ver `.gitignore`).
- Somente modelos de voz autorizados; modelos nunca são publicados.
- A instalação existente do Applio não é modificada por este projeto.

## Versões fixadas

- **Frontend:** Next.js 16.5.1, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.3, Zod 4.6.7, Vitest 5.1.2, React Testing Library 16.3.3, ESLint 10.16.0, Prettier 3.10.2. Lockfile: `apps/web/package-lock.json`.
- **Backend:** FastAPI 0.165.2, Uvicorn 0.56.0, Pydantic 2.14.4, Starlette 1.10.0, Pytest 9.2.0, HTTPX 0.29.0, OpenAI 3.65.0 (LLM + Whisper), Edge TTS 7.4.2, python-multipart 0.0.34. Lockfile: `apps/api/requirements.txt` (gerado por `pip freeze`) e versões fixadas em `apps/api/pyproject.toml`.
- **Inferência RVC e áudio:** nenhuma dependência Python nova — o motor reutiliza o `VoiceConverter` da instalação do Applio (torch, librosa, soundfile etc. pertencem ao ambiente do Applio, não ao backend) e o binário de sistema **ffmpeg** (8.1.2 nesta VM; confirmar a versão no Fedora com `ffmpeg -version`) para decodificar o MP3 da síntese. Parâmetros padrão de conversão: `f0_method=rmvpe`, `pitch_shift=0`, `index_rate=0.75`, `rms_mix_rate=1`, `protect=0.5`, `filter_radius=3` (configuráveis por `RVC_*`, validados na inicialização). Parâmetros opcionais só são enviados quando a assinatura do `convert_audio` instalado os aceita — a versão instalada no Fedora, por exemplo, não tem `filter_radius`, e nesse caso ele é ignorado.

## Desenvolvimento com OpenSpec (SDD)

Nenhuma funcionalidade é implementada antes da aprovação da especificação correspondente. O fluxo é: `proposal.md` → `specs/` → `design.md` → `tasks.md` → implementação → arquivamento em `openspec/changes/archive/`.

## Fora do escopo do MVP

Autenticação, banco de dados, memória de longo prazo, aplicativo mobile, automação residencial, integrações com calendários ou e-mails e hospedagem de produção.
