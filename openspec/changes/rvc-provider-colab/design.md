# Design — rvc-provider-colab

## Context

Ver `proposal.md` — Why. Estado atual: só existe o `LocalRVCProvider`, atrás da interface `VoiceProvider` (`Protocol` em `apps/api/app/services/voice_provider.py`); o pipeline de áudio (`audio_pipeline.py`) usa o provedor registrado no lifespan (`set_default_provider` / `get_default_provider`); o `GET /health` expõe `rvc.provider`, `rvc.model` e `rvc.reason`; a faixa de status do frontend lê esses campos. A conversão segmentada (`audio_segments.py`, limite `RVC_SEGMENT_SECONDS`) vive no motor local. Os números locais com entradas variadas já foram medidos (RVC de 5,79 s a 47,79 s); os números do Colab são só os históricos com o mesmo áudio repetido (primeira 8,01 s, média aquecida 0,34 s, T4).

O notebook do Colab, fora deste repositório, é o mesmo Applio que o Wesley já usa para o treino da voz da esposa. O código do notebook vive no Colab; esta change define o contrato que o notebook precisa expor e documenta os passos manuais — não versiona código de notebook.

## Goals / Non-Goals

**Goals:**

- O Colab vira o provedor principal de conversão RVC, com o local como fallback automático.
- Sem o Colab (ou sem a URL configurada), o sistema continua funcionando com o local, sem mudar nada para quem já usa.
- A falha de um provedor nunca quebra a conversa: o áudio original volta, com motivo explícito.
- O `GET /health` e a faixa de status mostram qual provedor está ativo e por que o fallback está ativo, sem mudança de layout.
- A verificação mede os mesmos 6 textos do benchmark local, para comparar com os números já medidos.

**Non-Goals:**

- Qualquer automação sobre a sessão do Colab: iniciar, manter viva, reiniciar, descobrir a URL ou contornar o tempo ocioso.
- Uso do Colab como hospedagem de produção ou como serviço permanente.
- Troca de provedor pela interface (a seleção continua por ambiente, como o `RVC_PROVIDER`).
- Mudança no contrato do frontend além do novo campo `rvc.fallback_reason` no `/health`.
- Remover o rótulo experimental do provedor Colab (ver decisão 1).
- Nova dependência de cliente HTTP — só biblioteca padrão (`urllib`), como o script de benchmark.

## Decisions

### 1. O provedor Colab continua experimental — e o que isso proíbe

**Decisão:** o rótulo experimental, registrado em `openspec/project.md`, é mantido. A integração proposta é: o Wesley inicia manualmente o notebook na própria sessão do Colab dele, o notebook expõe o endpoint de conversão, e ele copia a URL manualmente para o `.env` antes de subir o backend. Quando a sessão termina, o provedor fica indisponível e o local assume.

**O que NÃO será feito:** nenhum código que inicie, mantenha viva ou reinicie sessão do Colab; nenhum túnel automático; nenhum keep-alive, ping periódico ou laço de retentativas para driblar o tempo ocioso; nenhum uso do Colab como hospedagem de produção. O backend nunca "ressuscita" o Colab: depois de uma falha de conversão, o provedor Colab se marca indisponível até o reinício do backend (decisão 5).

**Racional:** a restrição original existe porque o Colab não é um servidor. A forma honesta de usá-lo é como acelerador manual de uma sessão do próprio usuário, com o local como rede de segurança. Automatizar a permanência seria contornar a restrição do serviço — exatamente o que a regra proíbe.

**Critério para deixar de ser experimental:** a verificação (tarefa 3.4) registra o fluxo manual completo e as condições da medição. Se o fluxo exigir contornar alguma restrição, a change não é arquivada. O rótulo só sai numa revisão futura, com evidência — não nesta change.

**Alternativas consideradas:**
- Túnel automático (ngrok ou similar) gerenciado pelo backend — rejeitado: é o mecanismo de contorno que a restrição proíbe, e adiciona um serviço externo ao caminho da voz.
- Laço de re-tentativas com backoff para "esperar o Colab voltar" — rejeitado: pagaria o timeout em cada requisição e tentaria driblar a indisponibilidade da sessão.
- Colab como único provedor, sem fallback local — rejeitado: qualquer queda de sessão deixaria a conversa sem voz personalizada, sem rede de segurança.

### 2. Contrato HTTP do endpoint de inferência no Colab

**Decisão:** a variável `RVC_COLAB_ENDPOINT_URL` contém a URL completa do endpoint de conversão (ex.: `https://<host>/convert`), sem que o backend presuma nenhum caminho. O backend faz `POST` nessa URL com:

- Corpo: os bytes WAV do áudio a converter (`Content-Type: audio/wav`).
- Parâmetros RVC como query parameters: `f0_method`, `pitch`, `index_rate`, `rms_mix_rate`, `protect` — os mesmos de `RVCConversionParams`, exceto `filter_radius`, que não existe na versão do Applio instalada no Fedora e não é presumido no Colab.
- Cabeçalho opcional `Authorization: Bearer <RVC_COLAB_TOKEN>`, só quando o token está configurado.
- Timeout de `RVC_COLAB_TIMEOUT_SECONDS` segundos por chamada (padrão 60, válido de 5 a 300).

Resposta de sucesso: HTTP 200 com o corpo em WAV (`audio/wav`), pronto para reproduzir no navegador. Qualquer outro status, corpo inválido ou falha de rede é `ProviderError` com o motivo, e o pipeline cai para o fallback (decisão 4).

**Racional:** o contrato é o menor possível — um POST com WAV e a resposta em WAV — e espelha o que o `VoiceConverter.convert_audio` já faz com arquivos. Parâmetros por query evitam inventar um formato de envelope; a URL completa evita presumir o framework do notebook (Gradio, FastAPI ou outro).

**Alternativas consideradas:**
- Envelope JSON com o áudio em base64 — rejeitado: infla o corpo em ~33% e exige um formato que o lado do notebook teria de implementar sem necessidade.
- Multipart/form-data — rejeitado: mais complexo dos dois lados para um único arquivo; o corpo bruto com `Content-Type: audio/wav` basta.
- Presumir o caminho `/convert` a partir de uma URL base — rejeitado: o notebook pode expor o endpoint em qualquer caminho; a URL completa é explícita.

### 3. Seleção do provedor principal por ambiente

**Decisão:** nova variável `RVC_PROVIDER`, com valores `rvc-local` (padrão) e `rvc-colab`. Valor inválido derruba o backend na inicialização com `RuntimeError` explícito, como `APP_ENV` inválido. Sem a variável, o comportamento atual é preservado: só o local existe e nada muda. Sem `RVC_COLAB_ENDPOINT_URL` quando o principal é `rvc-colab`, o provedor Colab é criado indisponível com motivo explícito e o backend sobe normalmente com o local — a falta da URL nunca derruba o backend, como a falta dos caminhos do modelo local nunca derrubou.

Novas variáveis (todas no `.env.example`, nenhuma versionada com valor real):

- `RVC_PROVIDER` — principal (`rvc-local` | `rvc-colab`, padrão `rvc-local`).
- `RVC_COLAB_ENDPOINT_URL` — URL completa do endpoint de conversão no Colab.
- `RVC_COLAB_TOKEN` — opcional, token Bearer do endpoint.
- `RVC_COLAB_TIMEOUT_SECONDS` — opcional, padrão 60, válido de 5 a 300.
- `RVC_COLAB_MODEL_NAME` — opcional, rótulo do modelo em execução no Colab, exibido no `/health` e na faixa de status (ex.: `Eric_Cartman_PTBR` no teste, o nome do modelo da esposa quando ele existir).

**Racional:** a seleção por ambiente segue o padrão de todas as variáveis RVC existentes. O padrão `rvc-local` preserva o comportamento de quem já roda o backend sem tocar no `.env`.

**Alternativas consideradas:**
- Seleção pela interface (troca em tempo de execução) — rejeitado: a seleção de provedor por ambiente já é o padrão do projeto; trocar em tempo de execução exigiria estado no backend e um endpoint novo, fora do escopo.
- Colab como padrão quando a URL está configurada, sem `RVC_PROVIDER` — rejeitado: implícito demais; a escolha do principal deve ser explícita.

### 4. Fallback automático no pipeline, na mesma requisição

**Decisão:** o lifespan constrói os dois provedores (principal e fallback) e registra os dois (`set_default_provider` para o principal, `set_fallback_provider` para o outro). O pipeline de áudio (`process_synthesized_audio`) tenta o principal; se ele estiver indisponível ou a conversão levantar `ProviderError`, tenta o fallback uma vez na mesma requisição. Se os dois falharem, devolve o áudio original com status `unavailable` e o motivo explícito — o comportamento atual, preservado.

A ordem é sempre principal → fallback, nunca o contrário. O provedor local continua sendo construído exatamente como hoje (`build_local_rvc_provider`); o Colab é construído por `build_colab_rvc_provider(settings)`, que nunca levanta.

**Racional:** o fallback na mesma requisição é o que o usuário percebe como "o Colab caiu e a voz continuou". Uma tentativa só evita laços de retentativa; a ordem fixa evita surpresas.

**Alternativas consideradas:**
- Fallback só na próxima requisição (trocar o provedor ativo após a falha) — rejeitado: a requisição que descobre a falha ficaria sem voz personalizada mesmo com o local disponível.
- Retentar o principal antes de cair para o fallback — rejeitado: pagaria o timeout duas vezes na mesma requisição.

### 5. Falha do Colab desativa o provedor até o reinício do backend

**Decisão:** quando uma conversão pelo Colab falha (`ProviderError`, timeout ou rede), o `ColabRVCProvider` registra o motivo e passa a responder `is_available == False` até o reinício do backend. O motivo fica explícito em `GET /health` (`rvc.reason` / `rvc.fallback_reason`). Reiniciar o backend recria o provedor e tenta o Colab de novo.

**Racional:** sem essa memória, cada requisição pagaria o timeout do Colab morto antes de cair para o local — com o padrão de 60 s, a conversa ficaria inutilizável a cada queda de sessão. Com ela, só a requisição que descobre a falha é lenta; as seguintes vão direto para o local. Não há verificação em segundo plano, polling ou timer: a reativação é o reinício do backend, o mesmo gesto que já recria o provedor local.

**Alternativas consideradas:**
- Verificação periódica em segundo plano para reativar o Colab — rejeitado: overengineering e polling num backend sem estado; o projeto já evita polling (a faixa de status não tem polling).
- Sem memória de falha (tentar o Colab em toda requisição) — rejeitado: pagaria o timeout em cada requisição enquanto o Colab estivesse fora.
- Reativar na próxima consulta ao `/health` — rejeitado: misturaria leitura de saúde com chamada de rede ao Colab; o `/health` deve ser barato e local.

### 6. Segmentação também no Colab, com os mesmos cabeçalhos

**Decisão:** o `ColabRVCProvider` divide o áudio em segmentos de no máximo `RVC_SEGMENT_SECONDS` segundos com `audio_segments.split_wav`, converte cada segmento com uma chamada HTTP (sequencial, na ordem) e concatena com `audio_segments.concatenate_wav`. O resultado carrega `segments` e `segment_durations_seconds`, como o motor local, para que `X-Koinonia-RVC-Segments` e `X-Koinonia-RVC-Seconds` continuem funcionando e a reprodução segmentada do frontend não mude.

**Racional:** a segmentação é o que faz o primeiro trecho tocar cedo; sem ela no Colab, um texto longo seria uma única chamada longa e o ganho de latência se perderia no total. Reutilizar `audio_segments` mantém o mesmo limite configurável e o mesmo formato de resultado dos dois provedores.

**Alternativas consideradas:**
- Converter o áudio inteiro numa só chamada — rejeitado: perde o benefício da segmentação e os cabeçalhos de segmentos.
- Chamadas em paralelo por segmento — rejeitado: complica a ordem e sobrecarrega o endpoint; a conversão por segmento no Colab já é rápida (0,34 s aquecido no histórico).

### 7. Saúde expõe o provedor ativo e o motivo do fallback

**Decisão:** o esquema `RVCHealthStatus` ganha o campo `fallback_reason: str | None`. Semântica dos campos:

- `provider`: nome do provedor ativo — o que o pipeline vai usar agora (`rvc-colab` quando o principal está disponível, `rvc-local` quando o fallback está ativo, `null` quando nenhum está disponível).
- `model`: nome do modelo do provedor ativo (`RVC_COLAB_MODEL_NAME` no Colab; o stem do `.pth` no local), `null` sem provedor disponível.
- `reason`: motivo explícito quando nenhum provedor está disponível.
- `fallback_reason`: motivo do fallback, só quando o principal configurado está indisponível e o local está ativo (ex.: "Colab indisponível: timeout após 60 s; usando o provedor local").

Para isso, o protocolo `VoiceProvider` ganha a propriedade `model_name: str | None` — o local devolve o nome do modelo carregado pelo motor; o Colab devolve `RVC_COLAB_MODEL_NAME`. O serviço de saúde deixa de acessar `provider.engine` diretamente e passa a usar a interface.

A faixa de status do frontend (`ProviderStatus`) exibe o provedor ativo e o modelo como hoje, e acrescenta o motivo do fallback como texto quando `fallback_reason` está presente — sem mudança de layout, sem polling, com atualização manual como hoje.

**Racional:** a saúde deve responder "o que vai acontecer na próxima síntese", não "o que está configurado". Um único campo novo basta: quando há fallback, o motivo explica qual era o principal e por que ele caiu.

**Alternativas consideradas:**
- Campos separados `configured_provider` e `active_provider` — rejeitado: overengineering para dois provedores; o motivo do fallback já implica qual era o principal.
- Manter `provider` como o principal configurado e expor o ativo em outro campo — rejeitado: inverte a pergunta que a interface e o benchmark fazem ("qual provedor está ativo?").

### 8. Testes com mocks do endpoint HTTP, sem Colab de verdade

**Decisão:** os testes do provedor Colab falsificam o transporte HTTP (`urllib.request.urlopen` falso) e cobrem: conversão bem-sucedida (WAV de volta, duração medida, modelo configurado); segmentação (áudio longo em vários segmentos, uma chamada por segmento, concatenação); timeout (vira `ProviderError` e desativa o provedor); status não-2xx (vira `ProviderError`); áudio vazio rejeitado; parâmetros inválidos rejeitados; fallback (principal falha → local converte; os dois falham → áudio original); saúde (provedor ativo, modelo e `fallback_reason`); configuração (valor inválido de `RVC_PROVIDER` derruba, URL ausente deixa o Colab indisponível sem derrubar o backend). Nenhum teste SHALL fazer HTTP real nem exigir sessão do Colab, modelo real ou GPU.

**Racional:** segue o padrão das changes anteriores (mocks para tudo que é externo). A integração real só é verificada na tarefa 3.4, no Colab do Wesley.

## Risks / Trade-offs

- **A sessão do Colab pode cair no meio do uso** → Mitigação: fallback automático para o local na mesma requisição e memória de falha (decisão 5); a conversa nunca quebra.
- **A URL do endpoint muda a cada sessão** → Mitigação: a URL é uma variável de ambiente, copiada manualmente; sem ela, o backend sobe com o local e avisa o motivo. O fluxo manual é documentado no README.
- **O Colab nem sempre entrega GPU (T4 não é garantido)** → Mitigação: a verificação registra a GPU efetiva junto com os números; se a sessão vier sem GPU, a medição é registrada como tal e a comparação com o local leva isso em conta.
- **O contrato do endpoint pode divergir da versão do Applio no Colab** → Mitigação: o contrato é mínimo (POST com WAV, resposta em WAV) e o lado do notebook é documentado no README; qualquer divergência vira `ProviderError` explícito com fallback.
- **O timeout padrão (60 s) pode ser curto para a primeira conversão fria no Colab** → Mitigação: configurável de 5 a 300 s; a verificação mede a primeira conversão fria e ajusta o padrão se necessário, com o ajuste registrado na tarefa.
- **O provedor continua experimental** → Mitigação: o rótulo é mantido em `openspec/project.md` e no README; o arquivamento depende da verificação registrar o fluxo manual dentro dos termos (decisão 1).

## Migration Plan

Não há migração de dados. Rollback é reverter os commits desta change: sem `RVC_PROVIDER`, o backend volta a usar só o provedor local. Quem já roda o backend sem tocar no `.env` não percebe nenhuma mudança — o padrão de `RVC_PROVIDER` é `rvc-local`.

## Open Questions

- Nenhuma. O contrato do endpoint, o fallback e a saúde estão definidos acima; a verificação no Colab real é a tarefa 3.4.
