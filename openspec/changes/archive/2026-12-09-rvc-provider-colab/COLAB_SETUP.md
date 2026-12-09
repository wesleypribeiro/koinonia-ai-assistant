# Setup do endpoint de inferência no Colab

> Documento da change `rvc-provider-colab`. O notebook do endpoint vive
> neste repositório, em
> `openspec/changes/archive/2026-12-09-rvc-provider-colab/koinonia-rvc-colab.ipynb`,
> e é aberto no Colab a cada sessão. Nada aqui é automatizado pelo
> backend: todos os passos abaixo são manuais.

## O notebook

- **Arquivo:** `openspec/changes/archive/2026-12-09-rvc-provider-colab/koinonia-rvc-colab.ipynb`
- **Como abrir no Colab (escolha uma):**
  - Abrir o Colab e usar `Arquivo → Fazer upload do notebook`, com o
    arquivo `.ipynb` baixado do repositório; ou
  - Abrir direto pelo GitHub:
    `https://colab.research.google.com/github/wesleypribeiro/koinonia-ai-assistant/blob/main/openspec/changes/archive/2026-12-09-rvc-provider-colab/koinonia-rvc-colab.ipynb`
- **Ambiente:** `Ambiente de execução → Alterar o tipo de ambiente →
  Acelerador de hardware → GPU` (a conversão RVC é o que justifica o
  Colab; sem GPU, o provedor local no Fedora é mais rápido).
- O notebook serve para qualquer modelo autorizado — o de exemplo
  (`Eric_Cartman_PTBR`) e a voz da esposa quando estiver treinada — só
  trocando os caminhos do `.pth` e do `.index` na célula de configuração.

## Fluxo manual (a cada sessão)

1. Abrir o notebook no Colab e executar as células **em ordem**:
   1. Verificação da GPU (`nvidia-smi`).
   2. Instalação do Applio (clone do repositório público + dependências).
   3. Envio do modelo (`.pth` + `.index`, por upload ou Google Drive)
      e configuração dos caminhos, do `f0_method` e do token opcional.
   4. Servidor de inferência (`POST /convert`, com o `VoiceConverter`).
   5. Túnel ngrok manual (com o seu token) — a célula imprime a URL
      pública do endpoint.
   6. Teste do endpoint com um WAV de exemplo.
2. Anotar a URL impressa pela célula do ngrok — ela muda a cada
   sessão. A URL completa do endpoint é `<url pública>/convert`.
3. No `.env` do backend (`apps/api/.env`), definir:
   - `RVC_PROVIDER=rvc-colab`
   - `RVC_COLAB_ENDPOINT_URL=<url completa do endpoint, com /convert>`
   - `RVC_COLAB_MODEL_NAME=<nome do modelo em execução, ex.: Eric_Cartman_PTBR>`
   - `RVC_COLAB_TOKEN=<token, só se AUTH_TOKEN estiver preenchido no notebook>`
4. Reiniciar o backend a partir de `apps/api`.
5. Conferir o `GET /health`: `rvc.provider` deve ser `rvc-colab` e
   `rvc.model` o nome do modelo.

Quando a sessão do Colab terminar, o endpoint some: o backend passa
a usar o provedor local automaticamente. Para voltar a usar o Colab,
repetir os passos acima numa nova sessão — não há reconexão automática.

## Contrato do endpoint

O backend faz `POST` na URL completa de `RVC_COLAB_ENDPOINT_URL`
(a URL impressa pelo notebook, com `/convert` no final):

- **Método:** `POST`
- **Rota:** `/convert`
- **Corpo:** os bytes WAV do áudio a converter (16 kHz, mono), com
  `Content-Type: audio/wav`.
- **Parâmetros RVC (query parameters):**
  - `f0_method` (ex.: `rmvpe`)
  - `pitch` (transposição em semitons, ex.: `0`)
  - `index_rate` (ex.: `0.75`)
  - `rms_mix_rate` (ex.: `1`)
  - `protect` (ex.: `0.5`)
- **Autenticação (opcional):** cabeçalho
  `Authorization: Bearer <RVC_COLAB_TOKEN>`, só quando o token está
  configurado no backend (e o mesmo valor em `AUTH_TOKEN` no notebook).
- **Timeout:** cada chamada tem o timeout de
  `RVC_COLAB_TIMEOUT_SECONDS` (padrão 60 s).
- **Resposta de sucesso:** HTTP 200 com o corpo em WAV (`audio/wav`),
  pronto para reproduzir no navegador.
- **Resposta de erro:** qualquer status diferente de 200, corpo
  inválido ou falha de rede é tratado como falha do provedor, com
  fallback para o local.

O endpoint deve converter **um segmento por chamada**: o backend
divide áudios longos em trechos de no máximo `RVC_SEGMENT_SECONDS`
segundos e faz uma chamada por trecho, na ordem.

## O que NÃO fazer

- Não automatizar a abertura, a permanência ou o reinício da sessão do Colab.
- Não criar túnel automático nem keep-alive para driblar o tempo ocioso.
- Não usar o Colab como hospedagem de produção: ele é um acelerador
  manual da sessão do usuário, com o provedor local como rede de
  segurança.
- Não versionar a URL do endpoint, o token, o modelo ou as gravações.

## Verificação

Com o notebook no ar e o backend com `RVC_PROVIDER=rvc-colab`, rodar o benchmark:

```bash
python3 apps/api/scripts/benchmark_synthesize.py
```

Registrar junto com os números: a GPU efetiva da sessão do Colab, a origem da URL do endpoint e a duração da sessão até o momento da medição.
