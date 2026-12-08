# Roteiro — Changes incrementais após `project-foundation`

> Planejamento, não implementação. Cada item abaixo SHALL virar uma change OpenSpec própria, com proposal, specs, design e tasks, e só será implementado após aprovação. A ordem é uma proposta de dependência, não um compromisso de datas.

## 1. `voice-conversation-core`

Conversação por voz e texto: reconhecimento de fala, geração de respostas com LLM, síntese de fala em português brasileiro (Edge TTS) e personalidade configurável por system prompt. Histórico da conversa durante a sessão.

Depende de: `project-foundation`.

## 2. `rvc-provider-local`

`LocalRVCProvider`: motor de inferência Python persistente, modelos pré-carregados em memória, sem iniciar um novo processo por conversão. Funciona independentemente do Colab. Inclui validação de arquivos de áudio e de parâmetros.

Depende de: `project-foundation`, `voice-conversation-core`.

## 3. `rvc-provider-colab`

`ColabRVCProvider` (experimental): integração com Google Colab somente por forma compatível com os termos de utilização da plataforma, sem mecanismos para contornar restrições do serviço. Não utilizar Modal, RunPod ou outros serviços externos de GPU.

Depende de: `project-foundation`, `voice-conversation-core`, `rvc-provider-local` (como referência de contrato).

## 4. `voice-provider-selection`

Seleção do provedor pela interface de configurações, pré-carregamento dos modelos de voz, conversão segmentada para reduzir a latência percebida e indicadores de processamento e latência. Tratamento de erros e indisponibilidade dos provedores.

Depende de: `rvc-provider-local`, `rvc-provider-colab`.

## 5. `jarvis-interface`

Interface futurista inspirada no JARVIS, esfera animada que reage ao áudio real, histórico da conversa na sessão e modo tela cheia para gravação de conteúdo.

Depende de: `voice-conversation-core`, `voice-provider-selection`.

## 6. `benchmark-validation`

Validação dos benchmarks existentes com entradas diferentes (não repetir o mesmo áudio), medindo primeira conversão e média aquecida em local (CPU, Fedora) e no Colab (GPU T4), sem inventar resultados.

Referência histórica a validar, não meta:
- Local: primeira 18,34 s; média aquecida 5,40 s (CPU, 4 threads, áudio de ~5 s).
- Colab: primeira 8,01 s; média aquecida 0,34 s (NVIDIA T4, áudio de ~5 s).

Depende de: `rvc-provider-local`, `rvc-provider-colab`.

## 7. `reels-recording`

Modo de gravação para o Reels da Koinonia Dev: tela cheia, enquadramento e fluxo de demonstração das capacidades de voz e IA. Pode ser fundido com `jarvis-interface` se a revisão decidir que não justifica uma change separada.

Depende de: `jarvis-interface`, `benchmark-validation`.

## Trabalho futuro identificado na verificação de `rvc-provider-local` (2026-12-08)

> Lacunas encontradas ao verificar a change no Fedora. Nenhuma delas foi corrigida — cada uma SHALL virar uma change OpenSpec própria, com proposal, specs, design e tasks, e só será implementada após aprovação.

### A. Backend não lê o `.env`

O `apps/api/app/config.py` lê somente `os.environ` e nunca carrega o `.env`, embora o README documente o arquivo e o `.env.example` exista. Na prática, o backend só subia com todas as variáveis passadas inline no comando do uvicorn. O `python-dotenv` já é dependência do projeto. A change futura deve fazer o backend carregar o `.env` de `apps/api` (sem quebrar a precedência das variáveis do ambiente nem o erro explícito quando falta uma variável obrigatória).

### B. `VoiceConverter` lê configuração por caminho relativo

O `VoiceConverter` do Applio lê `rvc/configs/48000.json` por caminho relativo ao diretório de trabalho. Rodar o backend a partir de `apps/api` faz o `/health` responder `rvc.available: false`; o contorno atual é rodar o uvicorn a partir da pasta do código do Applio com `--app-dir` apontando para `apps/api` (ver README, seção "Voz personalizada (RVC local)"). A change futura deve fazer o adaptador trocar temporariamente o diretório de trabalho para o `RVC_APPLIO_PATH` ao instanciar o conversor e a cada conversão, restaurando-o em seguida, para que o backend suba normalmente a partir de qualquer diretório.

## Fora do MVP (não planejar como change agora)

Autenticação, banco de dados, memória de longo prazo, aplicativo mobile, automação residencial, integrações com calendários ou e-mails e hospedagem de produção.
