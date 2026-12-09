# Setup do endpoint de inferência no Colab

> Documento da change `rvc-provider-colab`. O código do notebook vive no Colab, não neste repositório. Este documento define o contrato que o notebook precisa expor e os passos manuais — nada aqui é automatizado pelo backend.

## Fluxo manual (a cada sessão)

1. Abrir o notebook do Applio no Colab (a mesma sessão usada para o treino da voz da esposa, ou outra sessão com o Applio instalado).
2. Carregar o modelo RVC autorizado na sessão (`.pth` + `.index`).
3. Expor o endpoint de conversão conforme o contrato abaixo e anotar a URL pública dele.
4. No `.env` do backend (`apps/api/.env`), definir:
   - `RVC_PROVIDER=rvc-colab`
   - `RVC_COLAB_ENDPOINT_URL=<url completa do endpoint>`
   - `RVC_COLAB_MODEL_NAME=<nome do modelo em execução, ex.: Eric_Cartman_PTBR>`
   - `RVC_COLAB_TOKEN=<token, só se o endpoint exigir autenticação>`
5. Reiniciar o backend a partir de `apps/api`.
6. Conferir o `GET /health`: `rvc.provider` deve ser `rvc-colab` e `rvc.model` o nome do modelo.

Quando a sessão do Colab terminar, o endpoint some: o backend passa a usar o provedor local automaticamente. Para voltar a usar o Colab, repetir os passos acima numa nova sessão — não há reconexão automática.

## Contrato do endpoint

O backend faz `POST` na URL completa de `RVC_COLAB_ENDPOINT_URL`:

- **Método:** `POST`
- **Corpo:** os bytes WAV do áudio a converter (16 kHz, mono), com `Content-Type: audio/wav`.
- **Parâmetros RVC (query parameters):**
  - `f0_method` (ex.: `rmvpe`)
  - `pitch` (transposição em semitons, ex.: `0`)
  - `index_rate` (ex.: `0.75`)
  - `rms_mix_rate` (ex.: `1`)
  - `protect` (ex.: `0.5`)
- **Autenticação (opcional):** cabeçalho `Authorization: Bearer <RVC_COLAB_TOKEN>`, só quando o token está configurado no backend.
- **Timeout:** cada chamada tem o timeout de `RVC_COLAB_TIMEOUT_SECONDS` (padrão 60 s).
- **Resposta de sucesso:** HTTP 200 com o corpo em WAV (`audio/wav`), pronto para reproduzir no navegador.
- **Resposta de erro:** qualquer status diferente de 200, corpo inválido ou falha de rede é tratado como falha do provedor, com fallback para o local.

O endpoint deve converter **um segmento por chamada**: o backend divide áudios longos em trechos de no máximo `RVC_SEGMENT_SECONDS` segundos e faz uma chamada por trecho, na ordem.

## O que NÃO fazer

- Não automatizar a abertura, a permanência ou o reinício da sessão do Colab.
- Não criar túnel automático nem keep-alive para driblar o tempo ocioso.
- Não usar o Colab como hospedagem de produção: ele é um acelerador manual da sessão do usuário, com o provedor local como rede de segurança.
- Não versionar a URL do endpoint, o token, o modelo ou as gravações.

## Verificação

Com o notebook no ar e o backend com `RVC_PROVIDER=rvc-colab`, rodar o benchmark:

```bash
python3 apps/api/scripts/benchmark_synthesize.py
```

Registrar junto com os números: a GPU efetiva da sessão do Colab, a origem da URL do endpoint e a duração da sessão até o momento da medição.
