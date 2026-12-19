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
e o app funciona como hoje (botão e texto).

> **Receita corrigida (2026-12-10, aprovada por Wesley):** a versão
> anterior deste README dizia para treinar só com vozes sintéticas em
> pt-BR (Piper), sem gravações do Wesley — e isso estava errado. O
> próprio treinador recomendado
> ([`nibor1896/custom-wakeword-trainer`](https://github.com/nibor1896/custom-wakeword-trainer),
> README, seções "Key learnings" e "Recipe") mediu: **só sintético:
> ~8% de recall na voz real** (o modelo quase não reconhece a palavra
> quando uma pessoa de verdade fala) e **gravações reais + aumento de
> dados: ~90% de recall, 0% de falsos alarmes**. As vozes sintéticas
> ajudam como complemento, mas **o treino precisa da voz do Wesley
> gravada no microfone e no cômodo onde a assistente vai ouvir**.

### Passo 0 — Preparar o treinador (Fedora)

```bash
git clone https://github.com/nibor1896/custom-wakeword-trainer.git
cd custom-wakeword-trainer
python3.13 -m venv venv
source venv/bin/activate
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
pip install sounddevice
pip install onnx
```

Instale o **torch de CPU primeiro**: o `requirements.txt` traz o
torch com CUDA, que baixa vários GB de pacotes NVIDIA (cudnn 519 MB,
cublas 405 MB, cusparselt 170 MB, nvshmem 135 MB e outros) — no Fedora
do Wesley isso estourou a cota de disco (`ERROR: Could not install
packages due to an OSError: [Errno 122] Cota da disco excedida`,
2026-12-10). O torch de CPU é bem menor e não baixa os pacotes CUDA;
o treino em CPU funciona, só demora mais que em GPU.

O `sounddevice` precisa ser instalado à parte: o script de gravação
(`scripts/record_sessions.py`, linha 33) faz `import sounddevice`,
mas o pacote não está no `requirements.txt` do treinador — sem ele,
o `pos 50 8` falha com `ModuleNotFoundError: No module named
'sounddevice'` (2026-12-10). Se o `import sounddevice` falhar depois
com `OSError: PortAudio library not found`, falta a biblioteca de
sistema do PortAudio: `sudo dnf install portaudio`.

O `onnx` também precisa ser instalado à parte: o fim do `train.py`
exporta o modelo com `torch.onnx.export`, que exige o pacote `onnx`
— sem ele, o treino inteiro roda e só falha na exportação, com
`torch.onnx.OnnxExporterError: Module onnx is not installed!`
(2026-12-10) — e o modelo treinado se perde, então é preciso
treinar de novo.

O treinador foi testado no Windows com Python 3.13 — no Fedora os
caminhos são `venv/bin/activate` (não `venv\Scripts\`). Se algum
pacote travar na instalação, vale conferir o `requirements.txt` dele
antes de insistir. Precisa de ~20 GB livres se for baixar os
negativos prontos — ou pule esse download, como no passo 3.

**Se a instalação já falhou por cota de disco:** limpe o que ficou
pela metade e recomece do zero, com o torch de CPU primeiro. Para
diagnosticar, `df -h /home/wesleypribeiro` (espaço livre) e
`quota -s` (cota usada):

```bash
rm -rf venv
rm -rf ~/.cache/pip
python3.13 -m venv venv
source venv/bin/activate
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
pip install sounddevice
pip install onnx
```

**Se o pip ainda tentar baixar o torch com CUDA** (porque o
`requirements.txt` fixa a versão do torch), instale o resto sem ele:

```bash
grep -v "^torch" requirements.txt > requirements-cpu.txt
pip install -r requirements-cpu.txt
```

### Passo 0b — Baixar os modelos genéricos do openWakeWord

O `train.py` espera os dois modelos genéricos de extração de
features em `data/models/` — sem eles, falha com
`onnxruntime ... NoSuchFile: Load model from .../data/models/melspectrogram.onnx failed. File doesn't exist`
(2026-12-10). O README do treinador os lista como pré-requisito,
mas a receita não tem o passo de baixar. Baixe do release v0.5.1
do openWakeWord (os mesmos dois que o app web usa, com os tamanhos
e hashes conferidos):

```bash
mkdir -p data/models
cd data/models
wget https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/melspectrogram.onnx
wget https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/embedding_model.onnx
ls -l
sha256sum melspectrogram.onnx embedding_model.onnx
cd ../..
```

Conferência: `melspectrogram.onnx` com 1087958 bytes, SHA-256
`ba2b0e0f8b7b875369a2c89cb13360ff53bac436f2895cced9f479fa65eb176f`;
`embedding_model.onnx` com 1326578 bytes, SHA-256
`70d164290c1d095d1d4ee149bc5e00543250a7316b59f31d056cff7bd3075c1f`.
Não copie os modelos do pacote openwakeword instalado (versão
antiga, com embedding diferente — piora a precisão); baixe os da
v0.5.1.

### Passo 1 — Gravar os positivos: 50x "Lili" com a sua voz

Sessões limpas e separadas, com o microfone real, no cômodo onde a
assistente vai ficar. O script marca o ritmo sozinho — não toque no
teclado durante a gravação, porque o som da tecla entraria dentro dos
positivos e ensinaria o modelo errado.

```bash
python scripts/record_sessions.py pos 50 8
```

50 vezes a palavra "Lili", um sinal a cada 8 segundos. Fale natural,
como vai falar para acordar ela ("Lili, ...").

### Passo 2 — Gravar os negativos: os sons da casa

Um tipo por vez, também pelo microfone real, no mesmo cômodo. Os nomes
dos arquivos guardam a categoria, então depois dá para ver qual tipo
de som confunde o modelo.

```bash
python scripts/record_sessions.py neg 240 keyboard   # teclado, rápido e devagar
python scripts/record_sessions.py neg 180 tv         # TV / YouTube falando
python scripts/record_sessions.py neg 180 music      # música
python scripts/record_sessions.py neg 120 speech     # fala que não é "Lili"
python scripts/record_sessions.py neg  60 silence    # silêncio
```

Inclua também palavras parecidas com "Lili" ("ali", "Lili" dita por
outras pessoas) na sessão de fala — "Lili" é curta e tende a
confundir.

### Passo 3 — Pular o download de 16 GB (recomendado)

O treinador oferece um pacote pronto de negativos (~16 GB, 2000 h de
fala/música/ruído). Dá para pular: com `WW_NO_ACAV=1` ele usa só os
seus negativos gravados + silêncio — e o autor mediu resultado
**igual** ao do modelo com o pacote (na palavra "Anima": 90% de
recall, 0% de falsos alarmes). De quebra, evita uma licença
restritiva: o pacote é CC-BY-NC-SA (non-commercial) e um modelo
treinado com ele herda essa restrição.

### Passo 4 — Treinar

```bash
python scripts/train.py
```

Gera o `hey_horus.onnx` (~840 KB) — é o nome padrão de saída do
treinador, não `lili.onnx` (2026-12-11) — e imprime o recall e a
taxa de falsos alarmes nas gravações separadas para validação. O treino é informado
como menos de 1 h em GPU; em CPU funciona, só demora mais. A
alternativa paga é o serviço de treino em nuvem em
[openwakeword.com](https://openwakeword.com): treina e entrega o
`.onnx` em menos de uma hora.

**Se o `train.py` falhar com `TypeError: AudioFeatures.__init__()
got an unexpected keyword argument 'melspec_model_path'`:** o
`train.py` do treinador usa os nomes de parâmetro do openWakeWord
novo (0.5/0.6), mas o openwakeword instalado no venv é uma versão
antiga, que usa os nomes com `_onnx_` no meio (2026-12-10). Corrija
só as duas linhas da chamada do `AudioFeatures` em
`scripts/train.py` (linhas 42–43):

```python
F = AudioFeatures(
    melspec_onnx_model_path=os.path.join(MODELS_DIR, "melspectrogram.onnx"),
    embedding_onnx_model_path=os.path.join(MODELS_DIR, "embedding_model.onnx"),
)
```

Depois rode `python scripts/train.py` de novo. Para conferir os
nomes que a versão instalada aceita:
`python -c "import inspect; from openwakeword.utils import AudioFeatures; print(inspect.signature(AudioFeatures.__init__))"`.
Se aparecer outro erro de nome parecido depois, é a mesma causa
(nome que mudou entre versões) — mande o print.

### Passo 5 — Instalar e testar

1. Copiar o arquivo gerado (`hey_horus.onnx`, na raiz do treinador)
   para `apps/web/public/wake-word/lili.onnx` (nome exato,
   minúsculas).
2. Abrir o app, ligar a escuta e dizer "Lili, ..." — no console tem
   que aparecer `[WakeWord] "Lili" detectada`.
3. Testar falsos positivos (TV ligada, outras pessoas falando,
   teclado) e ajustar o limiar de confirmação (quatro pontuações consecutivas de pelo menos `0.9` por padrão, em
   `lib/wake-word.ts`) com a voz do Wesley e o ruído da casa, na
   verificação 5.1 da change.
4. Se os falsos positivos forem altos demais, o fallback é retreinar
   como "Oi, Lili" (arquivo `oi_lili.onnx` + trocar a palavra
   configurada).

### Se o modelo errar depois de pronto

Pontue todos os negativos com o modelo novo e ordene por score. Um
clipe isolado perto de 1,0 enquanto a categoria inteira fica perto de
0 é quase sempre um positivo contaminado no meio dos negativos —
isole o clipe e retreine, em vez de mexer no limiar. Se um som real
pontuar alto de verdade (teclas mecânicas são o clássico), grave mais
dessa categoria.

### Privacidade

As gravações ficam só no Fedora, locais, e não entram no Git — mesma
regra do `.pth`/`.index` e do `.glb`. O treino usa a sua voz, mas
nada dela sai do aparelho.

## Arquivos `.wasm` do ONNX Runtime Web

Os arquivos `ort-wasm-*.wasm` que o navegador busca em `/ort/` são
copiados de `node_modules/onnxruntime-web/dist/` para
`public/ort/` automaticamente no `postinstall`
(`scripts/copy-ort-wasm.mjs`). Eles também não entram no Git.
