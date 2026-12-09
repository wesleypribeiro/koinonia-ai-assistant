# Tasks — jarvis-interface

> Aprovação dispensada por Wesley em 2026-12-08 ("pode começar direto", no mesmo esquema da `voice-provider-selection`). A proposta, o design e os deltas de spec foram escritos antes do código de implementação. Nenhuma tarefa implementa o fluxo de gravação do Reels (change `reels-recording`, posterior), o provedor Colab (removido do desenvolvimento) ou qualquer mudança no backend.

## 1. Frontend — esfera, nível de áudio, histórico e tela cheia

- [x] 1.1 Criar `apps/web/lib/audio-level.ts` com `AudioLevelSource` (`getLevel(): number`, `close(): void`), `createMicrophoneLevelSource(stream)` e `createElementLevelSource(element)`, usando Web Audio `AnalyserNode`, RMS normalizado 0–1 com média móvel exponencial e piso de silêncio; a criação é tolerante (sem Web Audio, o nível é 0 e a conversa não quebra); e testes em `apps/web/lib/audio-level.test.ts` com a função pura de RMS e um `AudioContext` falso injetável
- [x] 1.2 Criar `apps/web/components/AudioOrb.tsx`: anéis concêntricos e núcleo ciano cuja escala e brilho seguem o nível de áudio via `requestAnimationFrame` com escrita direta no DOM (sem re-render por quadro); `role="img"` com `aria-label` do estado (`idle` | `listening` | `processing` | `speaking`); `prefers-reduced-motion` desativa a animação; mapeamento nível → estilo como função pura exportada (`levelToOrbStyle`); e testes em `apps/web/components/AudioOrb.test.tsx` (mapeamento, `aria-label` por estado, `prefers-reduced-motion`)
- [x] 1.3 Atualizar `apps/web/components/ChatConversation.tsx`: integrar a esfera (fonte de nível do microfone enquanto grava, fonte de nível do elemento de áudio enquanto reproduz), exibir a esfera acima da linha de estado, transformar a lista de mensagens em área rolável dedicada (`aria-label="Histórico da sessão"`) com rolagem automática para a mensagem mais recente, manter a reprodução segmentada, os indicadores de latência, o aviso de voz padrão e o tratamento de erros; atualizar `apps/web/components/ChatConversation.test.tsx`
- [x] 1.4 Criar `apps/web/components/FullscreenToggle.tsx`: botão com `aria-pressed` e rótulo visível que alterna a Fullscreen API e sincroniza o estado com o evento `fullscreenchange`; e testes em `apps/web/components/FullscreenToggle.test.tsx` com Fullscreen API falsa
- [x] 1.5 Atualizar `apps/web/components/ProviderStatus.tsx` para faixa compacta no cabeçalho do console, sem mudar o comportamento (consulta ao `/health`, atualização manual, motivo explícito); atualizar `apps/web/components/ProviderStatus.test.tsx` se necessário
- [x] 1.6 Atualizar `apps/web/app/page.tsx` para o layout console JARVIS (tema escuro fixo, coluna única mobile-first, cabeçalho com título e botão de tela cheia, faixa de status, conversa e URL do backend no rodapé) e `apps/web/app/globals.css` com as animações da esfera e o `prefers-reduced-motion`; atualizar `apps/web/app/page.test.tsx`
- [x] 1.7 Auditoria de acessibilidade e responsividade com as skills `ui-ux-pro-max` (`references/pro-rules.md`, checklist de entrega), `web-design-guidelines` (`references/command.md`) e `frontend-design`: contraste ≥ 4,5:1, alvos de toque ≥ 44×44 px, foco visível, rótulos em todos os controles, `prefers-reduced-motion` respeitado, sem rolagem horizontal em 360 px; registrar o resultado da auditoria aqui

  Auditoria realizada em 2026-12-08 (código, sem navegador real — a verificação visual e com microfone é a tarefa 2.1):
  - Contraste: texto principal `#f1f5f9` sobre `#05080f` (~17:1), secundário `#94a3b8` (~7:1), acento ciano sobre fundo escuro e sobre o botão de envio (~10:1) — todos acima de 4,5:1. Achado e corrigido: o rodapé usava `slate-500` (~4,2:1) e passou para `slate-400`.
  - Toque: todos os botões e o campo de texto têm altura mínima de 44 px (`min-h-11`); `cursor-pointer` e `touch-manipulation` adicionados aos botões; espaçamento de 8 px entre os controles do compositor.
  - Foco: `focus-visible:outline-2` com anel ciano em todos os controles; sem `outline-none`.
  - Rótulos: campo de texto com `label` (`htmlFor`), botões com rótulo visível, SVG decorativo com `aria-hidden`, esfera com `role="img"` e `aria-label` do estado, avisos com `role="status"`/`role="alert"`, hierarquia `h1` → `h2` e skip link "Pular para a conversa" adicionados.
  - Movimento: `prefers-reduced-motion` desativa o anel giratório (CSS) e a animação da esfera (JS); o anel é um loop decorativo mudo, que para sob movimento reduzido.
  - Layout: `h-dvh`, coluna única `max-w-2xl`, sem rolagem horizontal (conteúdo com `min-w-0`, faixa de status com `flex-wrap`, título com quebra); safe-area no topo e embaixo do console; `theme-color` `#05080f` no layout.
  - Exceção consciente: o brilho da esfera é animado via `box-shadow` (não só `transform`/`opacity`), num único elemento e sem impacto em layout — documentado aqui em vez de escondido.
  - Não verificável nesta VM (fica para 2.1): aparência real em 360 px, comportamento com leitor de tela e a esfera com áudio real.

- [x] 1.8 Correção de CORS no backend (bug encontrado na verificação 2.1, 2026-12-09): o backend FastAPI não tinha `CORSMiddleware`, então o navegador bloqueava as respostas — o log do uvicorn no Fedora mostrava `GET /health 200 OK`, mas a interface exibia "Backend indisponível: Não foi possível consultar o backend". Adicionado `CORSMiddleware` em `apps/api/app/main.py` liberando só as origens locais do frontend (`http://localhost:3000` e `http://127.0.0.1:3000`), métodos GET/POST/OPTIONS, cabeçalho `Content-Type` e expondo `X-Koinonia-RVC`, `X-Koinonia-RVC-Segments` e `X-Koinonia-RVC-Seconds` (sem eles o navegador não lê os cabeçalhos da síntese); testes em `apps/api/tests/test_cors.py` (preflight, GET com origem permitida, exposição dos cabeçalhos RVC e origem não listada sem `allow-origin`)

- [x] 1.9 Sincronização do texto com o áudio (feedback do Wesley na verificação 2.1, 2026-12-09: "a resposta está chegando antes do áudio"): a resposta do `/chat` não aparece mais inteira de uma vez — cada trecho é revelado no histórico quando o áudio dele começa a tocar (`ChatConversation.playReplyAudio` com callback `onPlayStart` em `playAudioBlob`, chamado após `audio.play()` resolver); se a síntese ou a reprodução de um trecho falhar (incluindo erro do elemento de áudio via `onerror`), o texto restante é revelado e o aviso de voz indisponível é exibido; sem `aria-live` no histórico (decisão documentada no código: o progresso é anunciado pela linha de estado `role="status"` e o texto completo fica no DOM); delta de spec em `specs/selecao-provedor-voz/spec.md` (requisito "Texto da resposta sincronizado com o áudio"); testes em `apps/web/components/ChatConversation.test.tsx` (revelação por trecho, fallback na falha de síntese e na falha de reprodução)

## 2. Verificação de ponta a ponta no navegador real (Wesley)

- [x] 2.1 Após o `git pull`, subir backend e frontend e verificar num navegador real com microfone: a esfera pulsa com a voz do microfone enquanto grava e com a voz da assistente enquanto fala, e fica estática no silêncio; entrar e sair da tela cheia pelo botão e pelo Esc; conferir o histórico rolando até a mensagem mais recente numa conversa longa; conferir a interface no celular (formato vertical, sem rolagem horizontal, botões com tamanho de toque adequado); registrar o que foi observado, sem inventar valores

  Verificado em 2026-12-09 no Fedora do Wesley, no navegador real (resposta: "Deu tudo certo"):
  - Faixa de status com provedor `rvc-local` e modelo `Eric_Cartman_PTBR` disponível.
  - Conversa por texto e por voz funcionando de ponta a ponta.
  - Histórico visível com rolagem.
  - Esfera reagindo ao áudio.
  - Sincronização texto/áudio com resposta longa: o texto foi revelado frase a frase junto com a voz (a tarefa 1.9 já estava marcada como concluída; a confirmação no navegador fecha a verificação).

## 3. Documentação e verificação final

- [x] 3.1 Atualizar o `README.md` com a interface JARVIS, a esfera reagindo ao áudio real e o modo tela cheia; atualizar o `ARCHITECTURE.md` se a estrutura do frontend mudar de forma relevante
- [x] 3.2 Executar a sequência completa de verificação (tipos, lint, format, testes de frontend e backend, build) e verificar que todos os comandos terminam com sucesso

## Verificação local (2026-12-08)

- Backend (Pytest): **78 passed** (sem mudanças no backend).
- Frontend (Vitest): **60 passed** em 9 arquivos (32 da baseline + 28 novos: nível de áudio 11, esfera 10, tela cheia 3, conversa 3, página 1).
- `typecheck`: OK · `lint`: OK · `format:check`: OK · `build:web`: OK.
- Ajustes durante a implementação: o `boxShadow` normalizado pelo jsdom exigiu asserções por conteúdo em vez de string exata no teste da esfera; a auditoria de acessibilidade (tarefa 1.7) corrigiu o contraste do rodapé (`slate-500` → `slate-400`), adicionou skip link, `cursor-pointer`/`touch-manipulation` nos botões, safe-area no topo do console e `theme-color` no layout.

## Correção de CORS (2026-12-09, tarefa 1.8)

- Backend (Pytest): **82 passed** (78 + 4 novos de CORS em `test_cors.py`).
- Frontend (Vitest): **60 passed** em 9 arquivos (sem mudanças no frontend).
- `typecheck`: OK · `lint`: OK · `format:check`: OK · `build:web`: OK.
- Causa: o backend não tinha `CORSMiddleware`; o navegador descartava as respostas mesmo com HTTP 200, e a interface mostrava "Backend indisponível" no Fedora. A correção libera só `http://localhost:3000` e `http://127.0.0.1:3000` e expõe os cabeçalhos `X-Koinonia-RVC-*`.

## Sincronização do texto com o áudio (2026-12-09, tarefa 1.9)

- Backend (Pytest): **82 passed** (sem mudanças no backend).
- Frontend (Vitest): **62 passed** em 9 arquivos (60 + 2 novos: fallback na falha de síntese e na falha de reprodução).
- `typecheck`: OK · `lint`: OK · `format:check`: OK · `build:web`: OK.
- Causa: na verificação no navegador real, Wesley notou que o texto da resposta chegava antes do áudio — o texto vinha do `/chat` na hora e o áudio precisava da síntese (Edge TTS + RVC, ~5 s). Agora cada trecho é revelado no histórico quando o áudio dele começa a tocar, e o texto restante é revelado mesmo se a voz falhar.

## Workflow follow-up

- Arquivar a change após a verificação 2.1 no navegador real, movendo-a para `openspec/changes/archive/` e promovendo as especificações para `openspec/specs/`.
- Verificar o resultado arquivado antes de iniciar a próxima change.
