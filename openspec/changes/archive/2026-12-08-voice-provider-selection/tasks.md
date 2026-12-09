# Tasks — voice-provider-selection

> Aprovação dispensada por Wesley em 2026-12-08 ("pode começar direto, não preciso aprovar"). A proposta, o design e os deltas de spec foram escritos antes do código de implementação. Nenhuma tarefa implementa o provedor Colab (removido do desenvolvimento), a interface JARVIS ou a validação formal de benchmarks.

## 1. Backend — modelo no `/health` e conversão segmentada

- [x] 1.1 Adicionar o campo `model: str | None = None` ao `RVCHealthStatus` (`apps/api/app/schemas/health.py`) e preenchê-lo em `get_health_status` (`apps/api/app/services/health.py`) com o nome do modelo carregado quando o provedor está disponível, e `null` quando não está
- [x] 1.2 Criar `apps/api/app/services/audio_segments.py` com `split_wav` (divide WAV 16 kHz mono em trechos de no máximo `RVC_SEGMENT_SECONDS` segundos, com o módulo `wave` da biblioteca padrão) e `concatenate_wav` (junta trechos WAV com os mesmos parâmetros em um único WAV), e testes em `apps/api/tests/test_audio_segments.py` com WAVs gerados em memória, sem ffmpeg e sem Applio
- [x] 1.3 Adicionar `RVC_SEGMENT_SECONDS` à configuração (`apps/api/app/config.py`, padrão 10, validado entre 1 e 60, com `RuntimeError` explícito fora do intervalo) e documentá-lo no `apps/api/.env.example`
- [x] 1.4 Integrar a segmentação ao `process_synthesized_audio` (`apps/api/app/services/audio_pipeline.py`): decodificar o MP3 uma vez, dividir, converter cada trecho com o provedor, concatenar e devolver o WAV com `segments`, `segment_durations_seconds` e `total_rvc_seconds`; sem provedor ou com o provedor indisponível, devolver o áudio original sem segmentação
- [x] 1.5 Propagar os metadados no `SynthesisResult` (`apps/api/app/services/speech.py`) e expor os cabeçalhos `X-Koinonia-RVC-Segments` e `X-Koinonia-RVC-Seconds` no `POST /synthesize` (`apps/api/app/routers/synthesize.py`) quando a conversão acontece
- [x] 1.6 Executar a suíte do backend e verificar que todos os testes passam, incluindo os novos testes de segmentação, dos cabeçalhos e do campo `rvc.model` no `/health`

## 2. Frontend — status do provedor, reprodução segmentada e latência

- [x] 2.1 Adicionar `fetchHealthStatus` em `apps/web/lib/api.ts` (consulta `GET /health` com validação leve do corpo) e mudar `synthesizeSpeech` para devolver `SynthesisAudio` (blob, `rvcStatus`, `segments`, `rvcSeconds) lidos dos cabeçalhos de resposta; atualizar `apps/web/lib/api.test.ts`
- [x] 2.2 Criar `apps/web/lib/sentences.ts` com `splitReplyIntoSegments(text, maxChars = 200)` (divisão por frase, agrupando frases curtas até o limite, sem cortar frases no meio; frase única maior que o limite é dividida na fronteira de palavra) e testes em `apps/web/lib/sentences.test.ts` com casos de fronteira
- [x] 2.3 Criar `apps/web/components/ProviderStatus.tsx` (consulta o `/health` ao montar, exibe provedor, modelo, disponibilidade e motivo quando indisponível, com botão de atualização manual e estado de erro quando o backend não responde) e testes em `apps/web/components/ProviderStatus.test.tsx` com `fetch` falso
- [x] 2.4 Atualizar `apps/web/components/ChatConversation.tsx`: reproduzir a resposta em trechos sequenciais (sintetizar e tocar cada trecho, aguardando o fim da reprodução antes do próximo), mostrar o progresso ("Falando (parte 1 de 3)…") e a latência medida de cada trecho (tempo de síntese no navegador e duração RVC do backend, quando informada); exibir aviso âmbar quando o áudio voltar com a voz padrão (`unavailable`/`disabled`) e manter a conversa e o histórico intactos em qualquer falha; atualizar `apps/web/components/ChatConversation.test.tsx`
- [x] 2.5 Exibir o `ProviderStatus` na página inicial (`apps/web/app/page.tsx`), acima da conversa, e atualizar `apps/web/app/page.test.tsx`
- [x] 2.6 Executar a suíte do frontend e verificar que todos os testes passam, incluindo os novos testes de segmentação, status do provedor e reprodução segmentada

## 3. Verificação de ponta a ponta no Fedora

- [x] 3.1 Após o `git pull` no Fedora, subir o backend a partir de `apps/api` usando somente o `.env` e verificar que `GET /health` responde `rvc.available: true` com `rvc.model` igual ao nome do modelo de exemplo e que a página inicial exibe o provedor e o modelo na tela de status; enviar uma mensagem longa pela interface e verificar que o primeiro trecho da resposta começa a tocar antes da síntese completa, que os indicadores de latência aparecem e que o áudio concatenado soa correto; registrar as durações observadas sem inventar valores

  Verificado em 2026-12-08 no Fedora do Wesley, com o modelo de exemplo `Eric_Cartman_PTBR` (resposta: "Tudo certo"):
  - Backend subiu a partir de `apps/api` usando somente o `.env`, após `git pull`.
  - `GET /health`: `rvc.available: true` com `rvc.model` igual ao nome do modelo de exemplo.
  - Página inicial exibe o provedor e o modelo na tela de status.
  - Mensagem longa pela interface: o primeiro trecho da resposta começou a tocar antes da síntese completa, os indicadores de latência apareceram e o áudio concatenado soou correto.
  - Durações medidas com `time curl` (texto "Olá, eu sou a Koinonia, sua assistente pessoal.", saída `/tmp/saida.wav`, HTTP 200, `x-koinonia-rvc: converted`, `audio/wav`, 294444 bytes nas duas chamadas): 1ª chamada total 7,36 s (`x-koinonia-rvc-segments: 1`, `x-koinonia-rvc-seconds: 6.27`) e 2ª chamada total 5,59 s (`x-koinonia-rvc-segments: 1`, `x-koinonia-rvc-seconds: 4.61`). O texto é curto, por isso só 1 segmento — o esperado.

## 4. Documentação e verificação final

- [x] 4.1 Atualizar o `README.md` com a tela de status do provedor, a conversão segmentada, os indicadores de latência e a variável `RVC_SEGMENT_SECONDS`
- [x] 4.2 Executar a sequência completa de verificação (tipos, lint, format, testes de frontend e backend, build) e verificar que todos os comandos terminam com sucesso

## Workflow follow-up

- Arquivar a change após a verificação 3.1 no Fedora, movendo-a para `openspec/changes/archive/` e promovendo as especificações para `openspec/specs/`.
- Verificar o resultado arquivado antes de iniciar a próxima change.


## Verificação local (2026-12-08)

- Backend (Pytest): **78 passed** (62 da baseline + 16 novos: segmentação, cabeçalhos, `rvc.model`/`rvc.provider` no `/health`, validação de `RVC_SEGMENT_SECONDS`).
- Frontend (Vitest): **32 passed** (16 da baseline + 16 novos: divisão em frases, metadados da síntese, status do provedor, reprodução segmentada e aviso de RVC indisponível).
- `typecheck`: OK · `lint`: OK · `format:check`: OK · `build:web`: OK.
- Ajuste durante a implementação: o `ProviderStatus` precisou de uma supressão pontual da regra `react-hooks/set-state-in-effect` (comentário justificando no código), porque a busca do `/health` ao montar é o uso legítimo de efeito e o estado só muda na continuação assíncrona da resposta.
