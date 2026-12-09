# Proposal — rvc-provider-colab

## Why

O provedor local funciona e foi verificado no Fedora, mas a latência dele é o gargalo da experiência: com entradas variadas, o RVC local levou de 5,79 s (texto curto, aquecido) a 47,79 s (texto longo) só de conversão, e os textos longos chegam a ~50 s de tempo total. A reprodução segmentada faz o primeiro trecho tocar antes, mas cada trecho seguinte ainda espera a conversão local — a conversa inteira fica lenta.

Os números do Colab, medidos por Wesley com o mesmo modelo RVC e o mesmo áudio de ~5 s repetido, mostram o que está em jogo:

- Local (Fedora, CPU, 4 threads): primeira 18,34 s; média aquecida 5,40 s.
- Colab (NVIDIA T4): primeira 8,01 s; média aquecida 0,34 s.

Na média aquecida, o Colab é umas 16 vezes mais rápido que o CPU local. É por isso que Wesley decidiu, em 2026-12-09, voltar com o Colab — desta vez como provedor **principal**, com o local como fallback automático quando o Colab estiver indisponível.

Esta change cria o `ColabRVCProvider`: ele recebe o áudio da síntese, envia para o endpoint de inferência do notebook no Colab (o mesmo Applio que já roda lá para o treino da voz da esposa) e devolve o áudio convertido, atrás da mesma interface `VoiceProvider` que o provedor local já implementa.

## What Changes

- Implementação do `ColabRVCProvider` atrás da interface de provedor de voz (`VoiceProvider`), com o mesmo contrato de retorno do provedor local (`RVCConversionResult`, com durações medidas e contagem de segmentos).
- Seleção do provedor principal por ambiente (`RVC_PROVIDER`: `rvc-colab` ou `rvc-local`, padrão `rvc-local` — sem a variável, o comportamento atual é preservado).
- Fallback automático: se o provedor principal falhar ou estiver indisponível, o pipeline tenta o outro provedor na mesma requisição; se os dois falharem, o áudio original é devolvido com o cabeçalho `X-Koinonia-RVC: unavailable` e o motivo explícito, como hoje.
- Integração por HTTP com o endpoint de inferência do notebook no Colab: a URL completa do endpoint vem de ambiente (`RVC_COLAB_ENDPOINT_URL`), informada manualmente a cada sessão; sem ela, o provedor Colab fica indisponível com motivo explícito e o backend sobe normalmente com o local.
- Conversão segmentada também no Colab: áudios longos são divididos em trechos de no máximo `RVC_SEGMENT_SECONDS` segundos e cada trecho é convertido por uma chamada HTTP, para que os cabeçalhos `X-Koinonia-RVC-Segments` e `X-Koinonia-RVC-Seconds` continuem funcionando.
- Visibilidade: o `GET /health` passa a expor o provedor ativo (`rvc.provider`), o nome do modelo ativo (`rvc.model`) e, quando o fallback está ativo, o motivo (`rvc.fallback_reason`). A faixa de status do frontend exibe o provedor ativo e o motivo do fallback, sem mudança de layout.
- Configuração por ambiente, sem credenciais ou URLs versionadas: `.env.example` atualizado com as novas variáveis.
- Testes automatizados com mocks do endpoint HTTP — nenhum teste SHALL chamar o Colab de verdade.
- Verificação com o mesmo ferramental de benchmark (`apps/api/scripts/benchmark_synthesize.py`, 6 textos fixos), comparando com os números locais já medidos, com as condições do Colab registradas junto com os números.
- Atualização do ROADMAP: o item 3 (`rvc-provider-colab`) passa de "removido" para reinstaurado, sem renumerar os demais itens.

## Restrição mantida — provedor Colab experimental

Esta change **não** remove o caráter experimental do provedor Colab. A restrição registrada em `openspec/project.md` permanece valendo:

> O provedor Colab é experimental até que seja validada uma forma de integração compatível com os termos de utilização da plataforma. Não utilizar mecanismos para contornar restrições do serviço.

O que esta change faz e o que ela NÃO faz, dentro dessa restrição:

- **Faz:** o backend chama por HTTP o endpoint de inferência de um notebook que o Wesley inicia manualmente na própria sessão do Colab dele (a mesma sessão que já usa para treinar a voz da esposa). A URL do endpoint é copiada manualmente para o `.env` a cada sessão.
- **NÃO faz:** nenhuma automação para iniciar, manter viva ou reiniciar uma sessão do Colab; nenhum túnel automático; nenhum keep-alive, ping periódico ou laço de retentativas para driblar o tempo ocioso; nenhum uso do Colab como hospedagem de produção. Quando a sessão termina ou o endpoint some, o provedor fica indisponível e o local assume — sem tentar ressuscitar o Colab.
- **Critério para deixar de ser experimental:** a verificação desta change (tarefa 3.4) registra o fluxo manual completo e as condições da medição. Se, na verificação, o fluxo exigir contornar alguma restrição do serviço, a change NÃO é arquivada e o provedor continua removido. O rótulo experimental só sai numa revisão futura, com evidência registrada — não nesta change.

## Capabilities

### New Capabilities

- `provedor-rvc-colab`: conversão de áudio com o modelo RVC no Colab, por HTTP, atrás da interface de provedor de voz, como provedor principal, com fallback automático para o provedor local.

### Modified Capabilities

- `provedor-rvc-local`: o provedor local passa a ser também o fallback automático quando o provedor principal (Colab) estiver indisponível ou falhar. O comportamento de conversão local não muda; os demais requisitos não mudam.
- `selecao-provedor-voz`: a faixa de status do provedor passa a exibir o provedor ativo e o motivo do fallback quando o fallback está ativo, sem mudança de layout; os demais requisitos (reprodução segmentada, latência, sincronização, aviso) não mudam.
- `validacao-benchmark`: o procedimento de medição com os 6 textos fixos passa a valer também para o provedor Colab, com as condições do Colab (GPU, sessão, origem da URL) registradas junto com os números. Os demais requisitos não mudam.

## Impact

- **Código novo:** provedor Colab, seleção do provedor principal, fallback no pipeline de áudio, campo `fallback_reason` no `GET /health`. Nenhuma mudança de contrato no frontend: a faixa de status já lê `rvc.provider`/`rvc.model` do `/health` e passa a ler também `rvc.fallback_reason`.
- **Dependências novas:** nenhuma — o cliente HTTP usa somente a biblioteca padrão do Python (`urllib`), como o script de benchmark já faz.
- **Sistemas afetados:** backend (conversão e saúde) e a faixa de status do frontend (só o texto exibido). O notebook do Colab, fora do repositório, precisa expor o endpoint de conversão conforme o contrato documentado no `design.md` — o código do notebook vive no Colab, não neste repositório.
- **Pré-requisitos para a aplicação:** um notebook no Colab com o Applio e o endpoint de conversão exposto, a URL do endpoint e o nome do modelo em execução; o provedor local continua configurado como fallback. Sem o endpoint, a implementação pode ser testada com mocks, mas a verificação de ponta a ponta exige a sessão do Colab no ar.

## Nota sobre aprovação

A aprovação desta proposta **não** foi dispensada por Wesley. A implementação só começa após a aprovação da proposta ou a dispensa explícita dele, como exige o SDD.

## Impacto da não aprovação

Sem esta change, o provedor local continua sendo o único provedor: as respostas longas continuam levando ~50 s de tempo total, com cada trecho esperando a conversão local. O Reels e a conversa continuam funcionando como hoje — só mais lentos.
