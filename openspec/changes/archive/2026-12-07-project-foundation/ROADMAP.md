# Roteiro — Changes incrementais após `project-foundation`

> Planejamento, não implementação. Cada item abaixo SHALL virar uma change OpenSpec própria, com proposal, specs, design e tasks, e só será implementado após aprovação. A ordem é uma proposta de dependência, não um compromisso de datas.

## 1. `voice-conversation-core`

Conversação por voz e texto: reconhecimento de fala, geração de respostas com LLM, síntese de fala em português brasileiro (Edge TTS) e personalidade configurável por system prompt. Histórico da conversa durante a sessão.

Depende de: `project-foundation`.

## 2. `rvc-provider-local`

`LocalRVCProvider`: motor de inferência Python persistente, modelos pré-carregados em memória, sem iniciar um novo processo por conversão. Funciona independentemente do Colab. Inclui validação de arquivos de áudio e de parâmetros.

Depende de: `project-foundation`, `voice-conversation-core`.

## 3. `rvc-provider-colab` — CONCLUÍDO em 2026-12-09

Removido do desenvolvimento por decisão de Wesley em 2026-12-08: o provedor local já foi verificado funcionando no Fedora, e o Colab era experimental, sem caminho de integração confirmado como compatível com os termos de utilização da plataforma.

Reinstaurado por decisão de Wesley em 2026-12-09, como provedor **principal**, com o local como fallback automático: os números medidos mostram o Colab (T4) umas 16 vezes mais rápido que o CPU local na média aquecida (0,34 s contra 5,40 s, mesmo modelo, áudio de ~5 s), e os textos longos levam ~50 s no total com o provedor local. O provedor Colab permanece **experimental** até que seja validada uma forma de integração compatível com os termos de utilização da plataforma; não utilizar mecanismos para contornar restrições do serviço. Ver change `rvc-provider-colab` (proposta aprovada para implementação direta em 2026-12-09, sem dispensa da verificação real no Colab).

**Concluído e arquivado em 2026-12-09** (`openspec/changes/archive/2026-12-09-rvc-provider-colab/`, nova spec `provedor-rvc-colab` promovida): verificação 3.4 com o Colab real (GPU T4, túnel ngrok manual) — endpoint HTTP 200 com WAV (78444 bytes, 39200 frames, 40000 Hz, 1 canal; conversão em 3,31 s para o segmento de ~1 s); `GET /health` com `rvc.provider: rvc-colab`, `rvc.model: Eric_Cartman_PTBR`, `fallback_reason: null`; benchmark com os 6 textos fixos cerca de 2x mais rápido no total que o local (longos de ~55 s para ~25-29 s). O fluxo manual (notebook iniciado por Wesley, URL copiada para o `.env` a cada sessão, local como fallback) foi registrado sem contornar restrições do serviço.

## 4. `voice-provider-selection`

Seleção do provedor pela interface de configurações, pré-carregamento dos modelos de voz, conversão segmentada para reduzir a latência percebida e indicadores de processamento e latência. Tratamento de erros e indisponibilidade do provedor local.

Depende de: `rvc-provider-local`.

> Com um único provedor (local), a seleção em si fica trivial; a change mantém o pré-carregamento, a conversão segmentada, os indicadores de latência e o tratamento de erros para o provedor local.

## 5. `jarvis-interface`

Interface futurista inspirada no JARVIS, esfera animada que reage ao áudio real, histórico da conversa na sessão e modo tela cheia para gravação de conteúdo.

Depende de: `voice-conversation-core`, `voice-provider-selection`.

## 6. `benchmark-validation`

Validação dos benchmarks existentes com entradas diferentes (não repetir o mesmo áudio), medindo primeira conversão e média aquecida no local (CPU, Fedora), sem inventar resultados.

Referência histórica, não meta — os números do Colab permanecem apenas como referência histórica e não serão validados, pois o provedor Colab foi removido do desenvolvimento em 2026-12-08:

- Local: primeira 18,34 s; média aquecida 5,40 s (CPU, 4 threads, áudio de ~5 s).
- Colab: primeira 8,01 s; média aquecida 0,34 s (NVIDIA T4, áudio de ~5 s).

Atualização em 2026-12-09: o provedor Colab foi reinstaurado como principal (item 3); a validação dos números do Colab com os 6 textos fixos passa a ser feita na change `rvc-provider-colab`, com as condições da sessão registradas junto com os números. **Feito em 2026-12-09:** a verificação 3.4 da `rvc-provider-colab` mediu os 6 textos com o provedor Colab ativo (GPU T4, túnel ngrok manual) e registrou os números e as condições no `tasks.md` da change arquivada e no README (seção Benchmarks).

Depende de: `rvc-provider-local`.

## 7. `reels-recording`

Modo de gravação para o Reels da Koinonia Dev: tela cheia, enquadramento e fluxo de demonstração das capacidades de voz e IA. Pode ser fundido com `jarvis-interface` se a revisão decidir que não justifica uma change separada.

Depende de: `jarvis-interface`, `benchmark-validation`.

## 8. `avatar-lili` — proposta em elaboração em 2026-12-09

A esposa de Wesley, a **Lili**, como a cara do assistente: avatar 3D dela no centro do console (no lugar da esfera JARVIS), com movimento idle e boca sincronizada com o áudio reproduzido (lip-sync por amplitude no MVP), e renome da persona para **Lili AI**. O modelo 3D (`.glb`) é gerado por Wesley numa ferramenta externa (Avaturn ou Ready Player Me) a partir de foto, servido localmente e nunca versionado — como o `.pth`/`.index` do RVC. O projeto e o repositório continuam `koinonia-ai-assistant`; só a persona muda. A proposta precisa da aprovação do Wesley antes de qualquer implementação (a decisão principal é a ferramenta que gera o modelo). O lip-sync preciso por visemas (Rhubarb) fica como evolução futura, fora do MVP; a troca do modelo de voz RVC pela voz da Lili é trabalho futuro (treino).

Depende de: `jarvis-interface`, `reels-recording`.

## 9. `versoes-fedora-android` — proposta em elaboração em 2026-12-10

Versão Fedora (desktop) e versão Android (celular) do aplicativo, com ativação por voz: falar "Lili..." seguido do pedido ativa a assistente, como a Alexa. A detecção da palavra roda no dispositivo (on-device) e só depois da ativação o áudio vai para o backend — nenhuma gravação é salva. O empacotamento recomendado é o Tauri 2.x, um só shell para as duas versões (`.rpm`/`.AppImage` no Fedora, `apk`/`aab` no Android), com a PWA como complemento instalável; o motor de wake word recomendado é o openWakeWord (grátis, sem chave), com o Porcupine só se o plano gratuito for confirmado no site oficial (fontes de 2026 afirmam que acabou em 30/06/2026) e o Sherpa-ONNX como plano B sem treino. O backend (RVC/Applio/Colab) continua no Fedora/Colab — o Android precisa alcançá-lo (mesma Wi-Fi, Tailscale ou túnel) e a versão Fedora tem como objetivo subir o backend sozinha. A proposta precisa da aprovação do Wesley antes de qualquer implementação (as decisões principais são: escuta em segundo plano, motor, empacotamento e como o Android alcança o backend). O avatar está pausado no commit `b007b9a` por decisão dele e a verificação 4.1 da `avatar-lili` continua pendente — fora desta change.

Depende de: `jarvis-interface`, `avatar-lili`.

## 10. `lista-local-tarefas` — aprovada e implementada em 2026-12-17; verificação no Fedora pendente

Primeira capacidade de ação da assistente: uma lista local de tarefas/lembretes dentro do próprio projeto, comandada por voz e texto ("Lili, adiciona comprar leite", "quais são minhas tarefas de hoje?"). O backend ganha tool calling (o modelo pede a ação, o backend executa e ela confirma falando) e a lista vive num arquivo local fora do Git. Escopo decidido por Wesley em 2026-12-17: só a lista local — calendário externo e automação residencial continuam fora. Wesley aprovou a proposta em 2026-12-17 com as quatro recomendações (sem disparo falado na v1, JSON local, painel somente leitura, vencimento opcional) e a implementação das tarefas 1.1–4.1 foi concluída na mesma data; falta a verificação no Fedora (tarefa 4.2, dele) antes do arquivamento.

Depende de: `voice-conversation-core`, `versoes-fedora-android` (a ativação por voz é o caminho natural do comando, mas a lista também funciona por texto e pelo botão).

## Trabalho futuro identificado na verificação de `rvc-provider-local` (2026-12-08)

> Lacunas encontradas ao verificar a change no Fedora. Nenhuma delas foi corrigida — cada uma SHALL virar uma change OpenSpec própria, com proposal, specs, design e tasks, e só será implementada após aprovação.

### A. Backend não lê o `.env`

O `apps/api/app/config.py` lê somente `os.environ` e nunca carrega o `.env`, embora o README documente o arquivo e o `.env.example` exista. Na prática, o backend só subia com todas as variáveis passadas inline no comando do uvicorn. O `python-dotenv` já é dependência do projeto. A change futura deve fazer o backend carregar o `.env` de `apps/api` (sem quebrar a precedência das variáveis do ambiente nem o erro explícito quando falta uma variável obrigatória).

### B. `VoiceConverter` lê configuração por caminho relativo

O `VoiceConverter` do Applio lê `rvc/configs/48000.json` por caminho relativo ao diretório de trabalho. Rodar o backend a partir de `apps/api` faz o `/health` responder `rvc.available: false`; o contorno atual é rodar o uvicorn a partir da pasta do código do Applio com `--app-dir` apontando para `apps/api` (ver README, seção "Voz personalizada (RVC local)"). A change futura deve fazer o adaptador trocar temporariamente o diretório de trabalho para o `RVC_APPLIO_PATH` ao instanciar o conversor e a cada conversão, restaurando-o em seguida, para que o backend suba normalmente a partir de qualquer diretório.

## Fora do MVP (não planejar como change agora)

Autenticação, banco de dados, memória de longo prazo, automação residencial, integrações com calendários ou e-mails e hospedagem de produção. (O aplicativo mobile entrou pela change 9, `versoes-fedora-android`; a lista local de tarefas da change 10 é um arquivo local, não um banco de dados — calendário externo e automação residencial seguem fora, por decisão de Wesley em 2026-12-17.)
