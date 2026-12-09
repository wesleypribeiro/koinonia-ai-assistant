# Tasks — rvc-provider-colab

> A aprovação desta proposta foi dispensada por Wesley em 2026-12-09 ("Pode implementar direto depois da proposta"). A proposta, o design, as tasks e os deltas de spec foram escritos antes do código de implementação, como exige o SDD, mas a implementação começa sem esperar aprovação.

> Nenhuma tarefa automatiza a sessão do Colab, cria túnel, keep-alive ou retentativa para driblar restrições do serviço. Nenhuma tarefa chama o Colab de verdade nos testes — só na verificação 3.4, com a sessão do Wesley no ar.

## 1. Contrato do endpoint e configuração

- [x] 1.1 Documentar o contrato do endpoint de inferência no Colab e os passos manuais do lado do notebook em `openspec/changes/rvc-provider-colab/COLAB_SETUP.md` (URL completa, método, corpo WAV, parâmetros por query, resposta WAV, token opcional, timeout), e verificar que o documento cita o contrato definido no `design.md` sem divergir dele
- [x] 1.2 Implementar a configuração do provedor Colab em `app/config.py` (`RVC_PROVIDER`, `RVC_COLAB_ENDPOINT_URL`, `RVC_COLAB_TOKEN`, `RVC_COLAB_TIMEOUT_SECONDS`, `RVC_COLAB_MODEL_NAME`), com validação que derruba o backend para valor inválido de `RVC_PROVIDER` ou timeout fora de 5 a 300, e verificar com testes que a falta da URL deixa o Colab indisponível sem derrubar o backend
- [x] 1.3 Atualizar `apps/api/.env.example` com as novas variáveis e seus padrões, e verificar que nenhum valor real está versionado

## 2. Provedor Colab, fallback e saúde

- [x] 2.1 Implementar o `ColabRVCProvider` em `apps/api/app/services/voice_provider.py` atrás da interface `VoiceProvider`, com cliente HTTP só de biblioteca padrão, segmentação com `audio_segments` (mesmo limite `RVC_SEGMENT_SECONDS`), duração medida por segmento e memória de falha (após uma falha, o provedor fica indisponível até o reinício do backend), e verificar com testes com transporte HTTP falso, incluindo timeout e status não-2xx
- [x] 2.2 Adicionar a propriedade `model_name` à interface `VoiceProvider` (o local devolve o modelo carregado pelo motor; o Colab devolve `RVC_COLAB_MODEL_NAME`), e verificar com testes que o `GET /health` não acessa mais `provider.engine` diretamente
- [x] 2.3 Implementar o fallback automático no pipeline de áudio (`audio_pipeline.py`): tentar o principal e, em falha, o fallback uma vez na mesma requisição; sem os dois, devolver o áudio original com `unavailable` e motivo explícito, e verificar com testes que a conversa nunca quebra por falha de provedor
- [x] 2.4 Ligar os dois provedores no lifespan (`main.py`): construir principal e fallback, registrar os dois (`set_default_provider` / `set_fallback_provider`) e liberar ambos no desligamento, e verificar com testes que o backend sobe sem a URL do Colab (só com o local) e sem nenhum provedor
- [x] 2.5 Expor o provedor ativo e o motivo do fallback no `GET /health` (`rvc.provider` = provedor ativo, `rvc.model` = modelo ativo, novo campo `rvc.fallback_reason` só quando o fallback está ativo), e verificar com testes que a saúde reflete cada combinação (Colab ativo, fallback ativo, nenhum disponível)
- [x] 2.6 Exibir o motivo do fallback na faixa de status do frontend (`ProviderStatus`), sem mudança de layout, e verificar com testes que o texto do motivo aparece quando `fallback_reason` está presente e some quando está ausente
- [x] 2.7 Cobrir o provedor Colab, o fallback e a saúde com testes Pytest e Vitest com mocks do endpoint HTTP, sem exigir sessão do Colab, modelo real ou GPU, e verificar executando as duas suítes

## 3. Verificação

- [x] 3.1 Atualizar o `README.md` com o provedor Colab (variáveis, fluxo manual da sessão, endpoint, fallback, rótulo experimental) e o `ARCHITECTURE.md` com os novos módulos e o fluxo de fallback, e verificar seguindo apenas os passos documentados
- [x] 3.2 Executar a sequência completa de verificação (tipos, lint, testes de frontend e backend) e verificar que todos os comandos terminam com sucesso
- [x] 3.3 Registrar as versões e os padrões usados (sem dependência nova; cliente HTTP só de biblioteca padrão) e verificar que os lockfiles e o `.env.example` estão atualizados
- [x] 3.4 Verificar de ponta a ponta com o Colab real do Wesley e medir com o ferramental de benchmark (`apps/api/scripts/benchmark_synthesize.py`, 6 textos fixos), registrando os números medidos sem inventar valores, com as condições do Colab (GPU efetiva, sessão, origem da URL, `RVC_SEGMENT_SECONDS` vigente)

## Verificação 3.4 (2026-12-09, Colab + Fedora)

Concluída por Wesley com o endpoint no Colab no ar e o backend no Fedora apontando para ele.

**Teste do endpoint no Colab:** após baixar o `rmvpe.pt` (181184272 bytes), a célula de teste do notebook retornou HTTP 200, `audio/wav`, 78444 bytes recebidos (32044 enviados), áudio convertido com 39200 frames, 40000 Hz, 1 canal. Log do servidor: `Conversion completed ... in 3.31 seconds` para o segmento de ~1 s.

**Saúde do backend no Fedora:** `GET /health` retornou `{"status":"ok","service":"koinonia-ai-assistant","environment":"development","rvc":{"available":true,"reason":null,"provider":"rvc-colab","model":"Eric_Cartman_PTBR","fallback_reason":null}}`.

**Benchmark com os 6 textos fixos:** modelo `Eric_Cartman_PTBR`, provedor `rvc-colab`, segmentos de até 10 s (`RVC_SEGMENT_SECONDS=10`); tempos totais incluindo Edge TTS; arquivo `benchmark-results-20261209-142629.json` (gravado no Fedora). Todos `converted`.

| id | fria | total (s) | RVC (s) | segmentos | status |
| --- | --- | --- | --- | --- | --- |
| curto-saudacao | sim | 5,98 | 4,73 | 1 | converted |
| curto-pergunta | não | 5,01 | 3,96 | 1 | converted |
| medio-agenda | não | 11,62 | 10,08 | 2 | converted |
| medio-numeros | não | 16,71 | 15,17 | 3 | converted |
| longo-narracao | não | 28,93 | 27,24 | 5 | converted |
| longo-explicacao | não | 24,55 | 22,71 | 4 | converted |

**Condições da sessão registradas junto com os números:** GPU efetiva T4; origem da URL do endpoint: túnel ngrok manual; a URL mudou após o restart do ambiente de execução (~11:09 -03) e o `.env` do backend foi atualizado com a nova URL antes da medição; medição às 11:26 -03; modelo de exemplo `Eric_Cartman_PTBR` (a voz final será a da esposa, a treinar).

**Comparação com o benchmark local no Fedora (2026-12-09, `benchmark-validation`, já arquivada):** mesmos 6 textos, provedor `rvc-local` — curto-saudacao fria total 10,27 s (RVC 8,75 s); curto-pergunta 6,98 s (5,79 s); medio-agenda 23,63 s (20,31 s); medio-numeros 32,82 s (26,05 s); longo-narracao 53,22 s (45,40 s); longo-explicacao 56,48 s (47,79 s). O Colab foi cerca de 2x mais rápido no total (textos longos de ~55 s para ~25-29 s). Essa comparação é uma observação destas duas medições, não uma garantia — as condições diferem (GPU T4 com túnel ngrok contra CPU local).

**Bugs encontrados durante a verificação e já corrigidos no notebook** (detalhes nas tarefas 4.4 a 4.8): upload do modelo no diretório errado (`f4fe48b`), URL do ngrok via `str(tunel)` (`8898b12`), célula de teste sem o corpo do erro (`44ce58c`), torchvision desalinhado ao torch instalado (`8e3827a`), `rmvpe.pt` ausente (`2149c38`).

Wesley testou também na interface do assistente (`localhost:3000`) com o provedor Colab ativo e confirmou: "Testado. Tudo certo".

## 4. Notebook do Colab (endpoint de inferência)

- [x] 4.1 Criar o notebook `openspec/changes/rvc-provider-colab/koinonia-rvc-colab.ipynb` (verificação da GPU, instalação do Applio, upload/Drive do modelo, servidor `POST /convert`, túnel ngrok manual com o token do usuário, teste do endpoint), com os caminhos do modelo configuráveis no topo e verificação da assinatura do `convert_audio` em tempo de execução (só passa os parâmetros opcionais aceitos), e verificar que o notebook é um `.ipynb` válido (nbformat) e que as células de código compilam
- [x] 4.2 Testar o contrato do endpoint localmente, sem Colab: extrair a célula do servidor e executá-la com um `VoiceConverter` falso (assinatura sem `filter_radius`, como a do Fedora), verificando WAV entra/WAV sai, query params lidos, Bearer exigido quando configurado, 401 sem token, 422 sem corpo e 500 quando a conversão não gera saída; e verificar com o `ColabRVCProvider` real do backend que ele converte um segmento através do servidor do notebook
- [x] 4.3 Atualizar o `COLAB_SETUP.md` com a localização do notebook, como abri-lo no Colab (upload ou via GitHub), o fluxo manual atualizado (incluindo a rota `/convert`) e manter o "o que NÃO fazer", e atualizar o README com a referência ao notebook

  Testado localmente: 15 verificações do servidor do notebook com o conversor falso + 1 conversão de ponta a ponta com o `ColabRVCProvider` real contra o servidor do notebook. Só o Colab real pode verificar: instalação do Applio no Colab, GPU, `VoiceConverter` real, túnel ngrok e latência — pendente na tarefa 3.4.

- [x] 4.4 Corrigir o diretório do upload do modelo na célula do modelo (`celula-05`): voltar o diretório de trabalho para `/content` com `os.chdir("/content")` antes de `files.upload()`, e estender a auto-detecção para procurar também no diretório de trabalho atual e em `/content/Applio`, e verificar simulando a lógica localmente nos dois cenários (upload em `/content` e arquivos já existentes em `/content/Applio`)

  Bug encontrado por Wesley na verificação 3.4 em 2026-12-09: a célula de instalação executa `%cd /content/Applio`, e o `%cd` persiste no kernel — o `files.upload()` da célula do modelo salvou os arquivos em `/content/Applio/`, mas a configuração e a auto-detecção procuravam em `/content`. O upload aparecia como 100% concluído ("Recebido: teste.pth (55227869 bytes)", "Recebido: teste.index (23851659 bytes)"), mas a célula falhava com `AssertionError: Modelo não encontrado: /content/teste.pth`. Wesley contornou na sessão movendo os arquivos para `/content`. Simulação local (sem Colab): o código antigo reproduz o `AssertionError`; com a correção, os arquivos são encontrados no upload em `/content`, na auto-detecção com outros nomes em `/content` e nos arquivos já existentes em `/content/Applio`.

- [x] 4.5 Corrigir a URL pública do túnel na célula do ngrok (`celula-09`): trocar `PUBLIC_URL = str(tunel)` por `PUBLIC_URL = tunel.public_url` e validar que a URL começa com `http://` ou `https://`, falhando com mensagem clara em vez de deixar o erro estourar só na célula de teste, e verificar simulando a lógica localmente com um túnel falso

  Bug encontrado por Wesley na verificação 3.4 em 2026-12-09: a célula do ngrok fazia `PUBLIC_URL = str(tunel)`, mas o `str()` de um `NgrokTunnel` devolve a representação do objeto (`NgrokTunnel: "https://....ngrok-free.dev" -> "http://localhost:8000"`), não só a URL — a célula de teste falhava com `URLError: <urlopen error unknown url type: ngroktunnel>`, porque o `urllib` interpretava `ngroktunnel:` como o esquema da URL. O `.env` do backend de Wesley já estava correto (ele extraiu a URL limpa de outro lugar), então o problema era só no notebook. Simulação local (sem Colab): com um túnel falso cujo `__str__` reproduz o formato do pyngrok, o código antigo guarda a representação e a validação a rejeita; com a correção, `PUBLIC_URL` é a URL limpa e a validação a aceita.

- [x] 4.6 Mostrar o corpo do erro HTTP na célula de teste (`celula-11`): envolver o `urlopen` principal em `try/except urllib.error.HTTPError` que imprime o código e o corpo da resposta decodificado e deixa o erro seguir (`raise`), mantendo o restante do comportamento da célula (confere 200 + WAV válido; confere 401 sem token quando há token), e verificar localmente com um servidor falso que devolve 500 com corpo JSON e 200 com WAV válido

  Melhoria pedida durante a verificação 3.4 em 2026-12-09: a célula de teste recebeu HTTP 500 do endpoint, mas o `urllib` só mostrava `HTTPError: HTTP Error 500: Internal Server Error` — o corpo da resposta, que traz o detalhe real do erro (`{"detail": "A conversão não gerou áudio."}` ou `{"detail": "Falha na conversão: ..."}`), não era exibido. O log visível só mostrava que a conversão começou, o download do embedder contentvec e o `POST /convert?... 500`. A causa do 500 ainda é desconhecida e depende do corpo do erro que Wesley vai trazer da sessão dele. Simulação local (sem Colab): com um servidor falso devolvendo 500 com `{"detail": ...}`, a célula agora imprime o código e o corpo do erro e o erro segue propagado; com 200 + WAV válido, o comportamento de sucesso é preservado.

- [x] 4.7 Alinhar o torchvision ao torch instalado na célula de instalação (`celula-03`): depois de instalar os requirements, ler `torch.__version__` e instalar o torchvision correspondente ao torch presente na sessão (mapa: torch 2.11 → torchvision 0.26.0, 2.12 → 0.27.0, 2.13 → 0.28.0, 2.14 → 0.29.0, com sufixo `+cu130` e `--index-url https://download.pytorch.org/whl/cu130`); pular a instalação quando o torchvision já está alinhado e avisar sem instalar nada quando o torch não está no mapa, e verificar simulando a lógica localmente para os casos do mapa e fora dele

  Bug encontrado por Wesley na verificação 3.4 em 2026-12-09: a instalação do Applio deixava o ambiente com `torchvision 0.29.1+cu130` e `torch 2.11.0` — combinação incompatível (o próprio pip avisou na instalação: "torchvision 0.29.1+cu130 requires torch>=2.14.0, but you have torch 2.11.0"). Na primeira conversão, o caminho do RVC importava algo do torchvision que faz `from torch._C._dynamo.eval_frame import _EvalFrameOverride` (símbolo que só existe no torch >= 2.14), e a conversão falhava com HTTP 500, corpo `{"detail":"Falha na conversão: cannot import name '_EvalFrameOverride' from 'torch._C._dynamo.eval_frame' (unknown location)"}`. O aviso anterior "Ignoring unavailable optional torchvision for HuBERT" é o mesmo problema aparecendo antes, sem travar — mas a conversão trava nele. O torch não é trocado (é o pré-instalado do Colab); só o torchvision é alinhado a ele. Simulação local (sem Colab): com torch 2.11.0 simulado e torchvision 0.29.1+cu130 instalado, o comando escolhido é `pip install -q "torchvision==0.26.0+cu130" --index-url https://download.pytorch.org/whl/cu130`; com torch 2.14.0, o comando é o torchvision 0.29.0+cu130; com torch fora do mapa, nada é instalado e um aviso claro é impresso; com o torchvision já alinhado, nada é instalado.

- [x] 4.8 Garantir o `rmvpe.pt` na célula do servidor (`celula-07`): antes de subir o uvicorn, verificar se `rvc/models/predictors/rmvpe.pt` existe sob `APPLIO_DIR` com tamanho maior que zero; se não existir (ou estiver vazio), baixar de `https://huggingface.co/IAHispano/Applio/resolve/main/Resources/predictors/rmvpe.pt` com `urllib.request` (biblioteca padrão, sem dependência nova), criando o diretório se preciso e validando que o arquivo baixado tem tamanho maior que zero; se já existir, não baixar de novo, e imprimir o que foi feito ("baixado" ou "já existia"), e verificar simulando a lógica localmente nos três cenários (ausente, presente e tamanho zero)

  Bug encontrado por Wesley na verificação 3.4 em 2026-12-09: após o restart do ambiente, a conversão avançou (modelo carregado, contentvec baixado, pesos 100%), mas voltou HTTP 500 com corpo `{"detail":"Falha na conversão: [Errno 2] No such file or directory: 'rvc/models/predictors/rmvpe.pt'"}`. Causa confirmada no código do Applio (`rvc/lib/tools/prerequisites_download.py`): o repo do Applio só tem um `.gitkeep` em `rvc/models/predictors/` — o `rmvpe.pt` não vem no clone; a interface do Applio baixa os preditores na primeira abertura, e o notebook nunca baixava. O erro mostra o caminho relativo `rvc/models/predictors/rmvpe.pt`, resolvido contra o cwd da conversão (`/content/Applio`, pelo contexto `_no_diretorio_applio`), então o destino correto é `APPLIO_DIR/rvc/models/predictors/rmvpe.pt`. Escopo mínimo: só o `rmvpe.pt` (método de f0 padrão do notebook, `F0_METHOD_PADRAO = "rmvpe"`); `fcpe.pt` e `swift.onnx` não são baixados agora — seriam necessários se alguém usar outro método de f0. Simulação local (sem Colab, com servidor HTTP local): arquivo ausente → baixa e o conteúdo é conferido; arquivo já presente → não baixa de novo; arquivo com tamanho zero → baixa de novo. Na sessão atual de Wesley, que usa a versão antiga do notebook, continua valendo o contorno manual de baixar o arquivo; a correção vale para a próxima abertura do notebook.

## Workflow follow-up

- Arquivar a change após a revisão e a aprovação, movendo-a para `openspec/changes/archive/` e promovendo as especificações para `openspec/specs/`.
- Verificar o resultado arquivado antes de iniciar a próxima change.
