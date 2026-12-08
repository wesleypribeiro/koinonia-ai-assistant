# Investigação da integração com o Applio — tarefa 1.1

> Nota da investigação somente de leitura exigida pela tarefa 1.1.
> Data: 2026-12-08. Ambiente da investigação: VM do assistente (nuvem),
> **sem** acesso ao computador Fedora do Wesley.

## O que foi verificado nesta VM

- **Não há instalação do Applio nesta VM.** `ls ~/.config/Applio` retorna
  "No such file or directory" e nenhuma pasta `*applio*` foi encontrada
  no sistema de arquivos. Não há arquivos `.pth`, `.index` nem áudio de
  teste aqui.
- **Não há dependências de inferência RVC no venv do backend**
  (`apps/api/.venv`): sem `torch`, `librosa`, `soundfile`, `faiss`,
  `numpy` ou `scipy`. O backend não instala essas dependências — elas
  pertencem à instalação do Applio.
- **ffmpeg está disponível** (`/usr/bin/ffmpeg`, versão 8.1.2) e é usado
  somente para decodificar o MP3 da síntese para WAV 16 kHz mono, formato
  que a inferência RVC espera. A proibição de "novo processo por
  conversão" refere-se a um novo processo **Python de inferência**; o
  ffmpeg é uma ferramenta de conversão de formato, não o motor.

## Ponto de entrada de inferência identificado (fonte pública)

Como a instalação real não está acessível aqui, o ponto de entrada foi
identificado a partir de uma cópia pública do código do Applio
(espelho de `rvc/infer/infer.py`, consultado em 2026-12-08 em
`https://huggingface.co/Pj12/Test/raw/main/infer.py` — cópia do arquivo
do repositório IAHispano/Applio). A versão instalada no Fedora do Wesley
**pode diferir**; por isso o adaptador verifica a assinatura em tempo de
carga e falha com erro explícito se ela não conferir (ver
`app/services/rvc_engine.py`, `ApplioInferenceBackend`).

- **Classe:** `VoiceConverter`, em `rvc/infer/infer.py`.
- **Método de conversão:** `VoiceConverter.convert_audio(...)`, baseado
  em **caminhos de arquivo** (entrada e saída), com esta assinatura
  (conforme a cópia consultada):

```python
convert_audio(
    audio_input_path: str,
    audio_output_path: str,
    model_path: str,          # arquivo .pth
    index_path: str,          # arquivo .index
    pitch: int = 0,           # transposição em semitons
    f0_file: str = None,
    f0_method: str = "rmvpe",
    index_rate: float = 0.75,
    volume_envelope: float = 1,   # "RMS mix rate" na interface
    protect: float = 0.5,
    hop_length: int = 128,
    split_audio: bool = False,
    f0_autotune: bool = False,
    filter_radius: int = 3,
    embedder_model: str = "contentvec",
    embedder_model_custom: str = None,
    clean_audio: bool = False,
    clean_strength: float = 0.5,
    export_format: str = "WAV",
    upscale_audio: bool = False,
    post_process: bool = False,
    resample_sr: int = 0,
    sid: int = 0,
    **kwargs,
)
```

- **Carregamento do modelo:** `convert_audio` chama `get_vc(model_path, sid)`,
  que carrega o checkpoint com `torch.load` (`load_model`), monta o
  `Synthesizer` (`setup_network`) e o `Pipeline` (`setup_vc_instance`).
  O motor deste projeto chama `get_vc` também no pré-carregamento, para
  validar o checkpoint na inicialização. Atenção: na cópia consultada,
  `convert_audio` invoca `get_vc` a cada conversão — ou seja, o
  pré-carregamento aquece o processo/torch/HuBERT e valida o modelo, mas
  a recarga do checkpoint por conversão é um comportamento interno do
  Applio nessa versão e precisa ser confirmado na versão instalada.
- **Saída:** o método grava o áudio convertido com `soundfile` em WAV
  (`export_format="WAV"`) e **engole exceções** (imprime o traceback e
  retorna `None`). Por isso o adaptador verifica se o arquivo de saída
  existe e não está vazio após a chamada, e falha com erro explícito
  caso contrário.
- **Dependências do módulo** (todas da instalação do Applio, não do
  backend): `torch`, `librosa`, `soundfile`, `numpy`, `scipy`,
  `noisereduce`, `pedalboard`, `rvc.infer.pipeline`,
  `rvc.lib.utils`, `rvc.lib.tools.split_audio`,
  `rvc.lib.algorithm.synthesizers`, `rvc.configs.config`.

## Decisão de integração

- O backend define um protocolo próprio, `RVCInferenceBackend`
  (`load` / `convert_wav` / `unload`, em `app/services/rvc_engine.py`),
  e o `ApplioInferenceBackend` é o adaptador desse protocolo para o
  `VoiceConverter` acima. O adaptador importa o módulo do Applio
  **somente por leitura**, a partir do caminho configurado em
  `RVC_APPLIO_PATH`, sem escrever nada na instalação.
- **Consequência prática:** para a inferência real funcionar, o backend
  precisa rodar em um ambiente Python que tenha as dependências do
  Applio (torch etc.) — na prática, o ambiente Python do Applio no
  Fedora. Se isso não for viável, o fallback documentado no `design.md`
  é um trabalhador persistente separado; vendorizar o mínimo da
  inferência RVC é a segunda alternativa. Nenhum dos dois fallbacks foi
  implementado nesta change.
- **Parâmetros padrão** do provedor (`RVCConversionParams`) usam os
  padrões da assinatura inspecionada: `f0_method="rmvpe"`,
  `pitch_shift=0`, `index_rate=0.75`, `rms_mix_rate=1`
  (`volume_envelope`), `protect=0.5`, `filter_radius=3`. A afinação
  fina pertence à change `benchmark-validation`.

## O que só pode ser confirmado no Fedora do Wesley

1. **Caminho do código-fonte do Applio** (`RVC_APPLIO_PATH`): confirmado
   em 2026-12-08 — `/home/wesleypribeiro/Documentos/Dione/apps/Applio/applio`
   (o diretório que contém `rvc/infer/infer.py`; a pasta de dados é
   `/home/wesleypribeiro/.config/Applio`). A pasta `Applio/` também contém
   `dione.json` e `env/`.
2. **Assinatura exata** de `VoiceConverter.convert_audio` na versão
   instalada — o adaptador verifica em tempo de carga e falha com erro
   explícito se os parâmetros esperados não existirem. Verificado em
   2026-12-08 (linhas 193-217 do `infer.py`): aceita `audio_input_path`,
   `audio_output_path`, `model_path`, `index_path`, `pitch=0`,
   `f0_method="rmvpe"`, `index_rate=0.75`, `volume_envelope=1.0`,
   `protect=0.5`, `hop_length=128`, `split_audio=False`,
   `f0_autotune=False`, `clean_audio=False`, `export_format="WAV"` e
   outros — todos compatíveis com o adaptador. **Resolvido**: `grep -n
   "filter_radius"` no arquivo inteiro não devolveu nada em 2026-12-08,
   ou seja, a versão instalada NÃO tem o parâmetro. O adaptador passou
   a enviar parâmetros opcionais somente quando a assinatura verificada
   em carga os aceita (ver `ApplioInferenceBackend` em
   `rvc_engine.py` e o teste
   `test_applio_backend_skips_filter_radius_when_unsupported`).
3. **Ambiente Python do Applio**: confirmado em 2026-12-08 — a pasta
   `env/` dentro de `Documentos/Dione/apps/Applio/` **é** o venv do
   Applio (Python 3.11, gerenciado pelo `uv`, sem `pip` instalado) e o
   backend rodou nele (`~/Documentos/Dione/apps/Applio/env/bin/python`).
4. **Modelo final**: o modelo de exemplo é o `Eric_Cartman_PTBR`
   (`.pth` em
   `/home/wesleypribeiro/.config/Applio/data/logs/Eric_Cartman_PTBR/Eric_Cartman_PTBR.pth`
   e `.index` em
   `/home/wesleypribeiro/.config/Applio/data/logs/IVF193_Flat_Eric_Cartman_PTBR/added_IVF193_Flat_nprobe_1_Eric_Cartman_PTBR_v2.index`).
   A voz final será a da esposa do Wesley, ainda a ser treinada — os
   caminhos desse modelo ainda não existem.
5. **Áudio de teste**: `/home/wesleypribeiro/benchmark-rvc/entrada.wav`
   — grafia confirmada pelo Wesley em 2026-12-08 (a home é
   `/home/wesleypribeiro/`).

## Verificação de ponta a ponta no Fedora — 2026-12-08 (tarefa 3.4)

- **Resultado:** `GET /health` retornou `rvc.available: true` e
  `POST /synthesize` retornou HTTP 200, cabeçalho
  `X-Koinonia-RVC: converted`, `audio/wav`, 294444 bytes, nas duas
  chamadas — 1ª em 8,27 s e 2ª em 5,87 s (tempos totais, incluindo
  Edge TTS). O log mostra `Using HiFi-GAN vocoder`. Wesley confirmou
  que o áudio `/tmp/saida.wav` soa com a voz do modelo
  `Eric_Cartman_PTBR`.
- **`rvc/configs/48000.json` por caminho relativo:** o
  `VoiceConverter` lê esse arquivo por caminho relativo ao diretório
  de trabalho. Rodar o uvicorn a partir de `apps/api` faz o `/health`
  responder `rvc.available: false` com `[Errno 2] No such file or
  directory: 'rvc/configs/48000.json'`. O contorno usado foi rodar o
  uvicorn com o diretório de trabalho na pasta do código do Applio.
  Correção definitiva (não implementada nesta change): o adaptador
  trocar temporariamente o diretório de trabalho para o
  `RVC_APPLIO_PATH` ao instanciar o conversor e a cada conversão.
- **Sombreamento do pacote `app`:** rodar a partir da pasta do Applio
  falhou com `ERROR: Error loading ASGI app. Could not import module
  "app.main"` — algo chamado `app` dentro da pasta do Applio sombreia
  o pacote `app` do backend, pois o diretório de trabalho entra
  primeiro no `sys.path`. O contorno usado foi o `--app-dir` do
  uvicorn apontando para `apps/api`. Ver o comando completo no
  `README.md`, seção "Voz personalizada (RVC local)".
- **Edge TTS 403:** as duas primeiras tentativas de `POST /synthesize`
  retornaram 503 com `403, message='Invalid response status'` em
  `wss://speech.platform.bing.com`. O teste direto da CLI do Edge TTS
  no env do Applio falhou com o mesmo 403, provando que não era o
  código do backend. Resolvido atualizando o `edge-tts` para 7.4.2 no
  env do Applio (com `ensurepip`, pois o env não tem `pip`, e aval do
  Wesley), seguido de reinício do servidor.
- **`.env` não é lido:** o backend só subiu com as variáveis passadas
  inline no comando; o `config.py` lê somente `os.environ` e nunca
  carrega o `.env` (ver "Trabalho futuro" no ROADMAP).
