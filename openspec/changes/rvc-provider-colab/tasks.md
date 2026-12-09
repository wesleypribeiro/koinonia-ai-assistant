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
- [ ] 3.4 Verificar de ponta a ponta com o Colab real do Wesley e medir com o ferramental de benchmark (`apps/api/scripts/benchmark_synthesize.py`, 6 textos fixos), registrando os números medidos sem inventar valores, com as condições do Colab (GPU efetiva, sessão, origem da URL, `RVC_SEGMENT_SECONDS` vigente)

  Pendente — verificação pelo Wesley, com uma sessão do Colab viva e o notebook de inferência no ar (`koinonia-rvc-colab.ipynb`). Sem ela, a change NÃO é arquivada.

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

## Workflow follow-up

- Arquivar a change após a revisão e a aprovação, movendo-a para `openspec/changes/archive/` e promovendo as especificações para `openspec/specs/`.
- Verificar o resultado arquivado antes de iniciar a próxima change.
