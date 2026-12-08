# Proposal — voice-provider-selection

## Why

O provedor RVC local já funciona de ponta a ponta, verificado no Fedora (2026-12-08): o modelo é pré-carregado na inicialização, a conversão é persistente e o `/health` expõe `rvc.available` e `rvc.reason`. Mas nada disso é visível para quem usa o aplicativo:

1. **Não há tela de status do provedor.** Para saber se a voz personalizada está ativa, qual modelo está carregado ou por que ela está indisponível, é preciso abrir o terminal e consultar o `/health` manualmente. Quando o provedor cai, a interface não diz nada — o áudio simplesmente volta a ser a voz padrão, sem aviso.
2. **Respostas longas demoram para começar a falar.** O `/synthesize` gera o áudio da resposta inteira (Edge TTS + RVC) e só depois o navegador começa a reproduzir. Uma resposta longa leva os mesmos ~6 s aquecidos (ou mais, na primeira conversão) antes de qualquer som — a latência percebida é a latência total.
3. **Não há indicador de latência.** Nem o tempo de síntese nem a duração da conversão RVC aparecem na interface, embora o backend já meça a duração de cada conversão no log (`koinonia.rvc`).
4. **O pré-carregamento existe, mas sem visibilidade.** O motor já pré-carrega o modelo no lifespan e o reutiliza entre conversões; o que falta é expor esse estado (modelo carregado) para a interface.

O provedor Colab foi removido do desenvolvimento em 2026-12-08 (commit `659bf34`): existe um só provedor, o local. A "seleção" em si fica trivial — esta change mantém a tela de status, a conversão segmentada, os indicadores de latência e o tratamento de erros para o provedor local.

## What Changes

- **Tela de status do provedor de voz** na página inicial, acima da conversa: um componente `ProviderStatus` que consulta o `GET /health` ao carregar e exibe o provedor local, o modelo carregado e a disponibilidade, com o motivo explícito quando indisponível. Botão de atualização manual; sem polling automático.
- **Modelo carregado exposto no `/health`**: o campo `rvc.model` passa a trazer o nome do modelo carregado (ex.: `Eric_Cartman_PTBR`) quando o provedor está disponível, e `null` quando não está. Campo aditivo; o contrato atual não muda.
- **Conversão segmentada no backend**: o pipeline de áudio passa a dividir o WAV da síntese em segmentos de no máximo `RVC_SEGMENT_SECONDS` (padrão: 10 s, configurável por ambiente, validado entre 1 e 60), converter cada segmento com o provedor e concatenar os WAVs resultantes. Sem provedor, ou com o provedor indisponível, o comportamento não muda (o áudio original é devolvido sem segmentação). A resposta do `/synthesize` passa a informar `X-Koinonia-RVC-Segments` (quantidade de segmentos) e `X-Koinonia-RVC-Seconds` (duração total da conversão RVC, medida, com 2 casas decimais) quando a conversão acontece.
- **Reprodução segmentada no frontend**: a resposta do LLM é dividida em frases no navegador e cada trecho é sintetizado e reproduzido em sequência — o primeiro trecho começa a tocar assim que fica pronto, sem esperar a resposta inteira. A divisão respeita fronteiras de frase e nunca corta uma frase no meio, salvo uma frase única maior que o limite (200 caracteres), que é dividida na fronteira de palavra.
- **Indicadores de latência**: a cada trecho reproduzido, a interface mostra o tempo medido no navegador (da requisição à resposta) e a duração RVC informada pelo backend, quando disponível. Nenhum valor é inventado ou estimado.
- **Tratamento de erros na interface**: quando o áudio volta com a voz padrão porque o provedor está indisponível, a interface exibe um aviso explícito e continua reproduzindo — a conversa e o histórico nunca são apagados por falha do provedor. Quando o backend está fora do ar, a tela de status mostra o erro explicitamente.
- **Pré-carregamento**: verificado — já existe (lifespan pré-carrega o modelo; o motor é idempotente e reutilizado entre conversões). Esta change não cria lógica nova de pré-carregamento; só expõe o estado (modelo carregado) no `/health` e na tela de status.
- Testes automatizados com mocks para tudo que é novo — nenhum teste SHALL exigir o modelo real, a instalação do Applio ou uma GPU.
- Documentação atualizada: o `README.md` passa a descrever a tela de status, a segmentação e os indicadores de latência.

## Capabilities

### New Capabilities

- `selecao-provedor-voz`: tela de status do provedor de voz, reprodução segmentada da resposta, indicadores de latência e aviso de voz personalizada indisponível sem apagar a conversa.

### Modified Capabilities

- `sintese-fala`: o pipeline de áudio passa a segmentar áudios longos antes da conversão RVC e a informar quantidade de segmentos e duração total da conversão. Os demais requisitos de `sintese-fala` não mudam.
- `provedor-rvc-local`: o `GET /health` passa a expor o nome do modelo RVC carregado. Os demais requisitos de `provedor-rvc-local` não mudam.

## Impact

- **Código alterado:** backend — `apps/api/app/services/audio_segments.py` (novo, divisão e concatenação de WAV com a biblioteca padrão), `apps/api/app/services/audio_pipeline.py` (segmentação na conversão), `apps/api/app/services/speech.py` (durações e contagem no resultado), `apps/api/app/routers/synthesize.py` (novos cabeçalhos), `apps/api/app/schemas/health.py` e `apps/api/app/services/health.py` (campo `rvc.model`), `apps/api/app/config.py` (`RVC_SEGMENT_SECONDS`); frontend — `apps/web/lib/api.ts` (status de saúde e metadados da síntese), `apps/web/lib/sentences.ts` (novo, divisão em frases), `apps/web/components/ProviderStatus.tsx` (novo), `apps/web/components/ChatConversation.tsx` (reprodução segmentada, indicadores e aviso), `apps/web/app/page.tsx` (exibe o status do provedor). Testes em `apps/api/tests/test_audio_segments.py` (novo), `test_synthesize.py`, `test_health.py` e `apps/web/lib/api.test.ts`, `apps/web/lib/sentences.test.ts` (novo), `apps/web/components/ProviderStatus.test.tsx` (novo) e `ChatConversation.test.tsx`.
- **Dependências novas:** nenhuma. A divisão de WAV usa a biblioteca padrão do Python (`wave`); o frontend não ganha dependência.
- **Sistemas afetados:** somente a conversa existente. Nenhuma chamada ao Colab ou a serviço externo de GPU.
- **Pré-requisitos para a aplicação:** nenhum insumo novo — a verificação usa o mesmo modelo de exemplo e o mesmo backend já testado no Fedora.

## Nota sobre aprovação

Wesley dispensou a aprovação desta proposta em 2026-12-08 ("pode começar direto, não preciso aprovar"). A proposta, o design, as tasks e os deltas de spec foram escritos antes do código de implementação, como exige o SDD, mas a implementação começa sem esperar aprovação.

## Impacto da não aprovação

Não aplicável — a aprovação foi dispensada por Wesley. Sem esta change, a interface continuaria sem mostrar o estado do provedor, as respostas longas continuariam esperando a síntese completa antes de tocar, e não haveria indicador de latência nem aviso quando a voz personalizada estivesse indisponível.
