# Modelos de wake word (openWakeWord)

Esta pasta serve os modelos `.onnx` da escuta por voz, como arquivos
locais. Os modelos **nunca entram no repositório** (ver `.gitignore`:
`*.onnx`) — como o `.glb` do avatar e o `.pth`/`.index` do RVC.

## O que já está aqui

| Arquivo                | Origem                         | Tamanho         | SHA-256            |
| ---------------------- | ------------------------------ | --------------- | ------------------ |
| `melspectrogram.onnx`  | Release v0.5.1 do openWakeWord | 1.087.958 bytes | `ba2b0e0f…eb176f`  |
| `embedding_model.onnx` | Release v0.5.1 do openWakeWord | 1.326.578 bytes | `70d16429…3075c1f` |

Os dois extratores são compartilhados por qualquer palavra e são
públicos do projeto openWakeWord (Apache-2.0). Para baixar (ou
verificar) de novo: `node scripts/fetch-wake-word-models.mjs` na pasta
`apps/web`.

## O que falta: `lili.onnx` (tarefa 0.2 da change)

O modelo da palavra "Lili" ainda **não existe** — ele precisa ser
treinado. Sem ele, o motor fica indisponível, a escuta fica desligada
e o app funciona como hoje (botão e texto). Para treinar e entregar:

1. **Treinar o modelo "Lili"** com o treinador do openWakeWord.
   Caminho recomendado (a validar, pois o notebook oficial é relatado
   como desatualizado desde 2023): o treinador local comunitário
   [`nibor1896/custom-wakeword-trainer`](https://github.com/nibor1896/custom-wakeword-trainer)
   ou o serviço de treino em nuvem em
   [openwakeword.com](https://openwakeword.com) (pago, entrega o
   `.onnx` em menos de uma hora). O treino usa vozes sintéticas em
   pt-BR (Piper) como positivos, mais negativos (fala e ruído que não
   é a palavra); o projeto informa menos de 1 h em GPU. Não use
   gravações do Wesley: o treino é só com voz sintética.
2. **Salvar o arquivo treinado aqui**, com o nome exato `lili.onnx`
   (minúsculas, igual à palavra de ativação).
3. **Ajustar o limiar inicial** (padrão `0.5`, em
   `lib/wake-word.ts`) com a voz do Wesley e o ruído da casa, na
   verificação 5.1 da change. Se os falsos positivos forem altos
   ("Lili" é curta e parecida com "ali"), o fallback é retreinar como
   "Oi, Lili" (arquivo `oi_lili.onnx` + trocar a palavra configurada).

## Arquivos `.wasm` do ONNX Runtime Web

Os arquivos `ort-wasm-*.wasm` que o navegador busca em `/ort/` são
copiados de `node_modules/onnxruntime-web/dist/` para
`public/ort/` automaticamente no `postinstall`
(`scripts/copy-ort-wasm.mjs`). Eles também não entram no Git.
