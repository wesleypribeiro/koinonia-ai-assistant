# Tasks — reels-recording

> Aprovação dispensada por Wesley em 2026-12-09 ("Sim, por favor", no mesmo esquema das changes anteriores). A proposta, o design e os deltas de spec foram escritos antes do código de implementação. Nenhuma tarefa implementa captura de vídeo no navegador (`MediaRecorder`, upload ou edição), qualquer mudança no backend ou o provedor Colab (removido do desenvolvimento).

## 1. Frontend — modo de gravação, enquadramento 9:16 e fluxo de demonstração

- [x] 1.1 Criar `apps/web/lib/fullscreen.ts` com `enterFullscreen()` e `exitFullscreen()` — chamadas guardadas à Fullscreen API (`typeof ... === "function"`), que silenciam a falha e devolvem `Promise<void>`; e testes em `apps/web/lib/fullscreen.test.ts` com `document` falso (API presente, API ausente, falha na chamada)
- [x] 1.2 Atualizar `apps/web/components/FullscreenToggle.tsx` para usar o helper de `lib/fullscreen.ts`, sem mudar o comportamento (sincronização por `fullscreenchange`, `aria-pressed`, rótulo visível); atualizar `apps/web/components/FullscreenToggle.test.tsx` se necessário
- [x] 1.3 Criar `apps/web/components/RecordingToggle.tsx`: botão com `aria-pressed` e rótulo visível ("Gravar Reels" / "Parar gravação"), que chama `onToggle`; e testes em `apps/web/components/RecordingToggle.test.tsx` (rótulo e `aria-pressed` por estado, chamada de `onToggle`)
- [x] 1.4 Criar `apps/web/lib/demo-script.ts` com a lista fixa `DEMO_SUGGESTIONS: string[]` (5 falas em português brasileiro — apresentação, capacidades, o que é um modelo RVC, piada curta, curiosidade sobre o espaço) e testes em `apps/web/lib/demo-script.test.ts` (5 falas, não vazias)
- [x] 1.5 Criar `apps/web/components/DemoScript.tsx`: painel com rótulo de seção e um botão por sugestão, que chama `onSelect(text)` ao clicar; botões desativados quando `disabled` é verdadeiro; e testes em `apps/web/components/DemoScript.test.tsx` (clique chama `onSelect` com o texto, botões desativados quando ocupado)
- [x] 1.6 Atualizar `apps/web/components/ChatConversation.tsx`: receber a prop `recording: boolean` e renderizar o painel de demonstração só em modo de gravação, ligando `onSelect` ao `sendMessage` existente; atualizar `apps/web/components/ChatConversation.test.tsx` (painel ausente fora do modo de gravação, presente em modo de gravação, sugestão envia a mensagem)
- [x] 1.7 Atualizar `apps/web/app/page.tsx`: estado `recording` na página, com o botão de gravação no cabeçalho (ao lado do botão de tela cheia) e o indicador "Gravando" (ponto vermelho `aria-hidden` + texto, nunca só a cor); em modo de gravação, a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia NÃO são renderizados, o título continua visível, o console ganha `max-w-[calc(100dvh*9/16)]` centralizado e ativar a gravação chama `enterFullscreen()` (desativar chama `exitFullscreen()`); sair da tela cheia pelo Esc NÃO desativa o modo de gravação; atualizar `apps/web/app/page.test.tsx`
- [x] 1.8 Auditoria de acessibilidade e responsividade do modo de gravação com as skills `ui-ux-pro-max`, `web-design-guidelines` e `frontend-design`: contraste ≥ 4,5:1, alvos de toque ≥ 44×44 px, foco visível, rótulos em todos os controles novos, `prefers-reduced-motion` respeitado (o ponto do indicador não pulsa sob movimento reduzido), enquadramento 9:16 sem rolagem horizontal em 360 px; registrar o resultado da auditoria aqui

  Auditoria realizada em 2026-12-09 (código, sem navegador real — a verificação visual e no celular é a tarefa 2.1):
  - Contraste: botão de gravação `red-100` sobre `#05080f` (> 10:1), indicador "Gravando" `red-300` sobre `#05080f` (~7:1), título do painel `slate-400` (~7:1), botões de sugestão `cyan-100` sobre painel escuro — todos acima de 4,5:1. O indicador não depende só da cor: o ponto vermelho é acompanhado do texto "Gravando" e do botão "Parar gravação".
  - Toque: botão de gravação e botões de sugestão com altura mínima de 44 px (`min-h-11`); `cursor-pointer` e `touch-manipulation` em todos os botões novos; espaçamento de 8 px entre os controles.
  - Foco: `focus-visible:outline-2` com anel em todos os controles novos; sem `outline-none`.
  - Rótulos: botão de gravação com rótulo visível e `aria-pressed`, painel de demonstração com `aria-label` de seção, botões de sugestão com o texto da fala, indicador "Gravando" com `role="status"`.
  - Movimento: o ponto do indicador é estático (sem animação), então não há o que desativar sob `prefers-reduced-motion`; a esfera mantém o comportamento já auditado na `jarvis-interface`.
  - Layout: achado e corrigido — em modo de gravação numa tela de 360 px, o cabeçalho (título + indicador + botão "Parar gravação") ficaria apertado demais e poderia estourar a largura; o cabeçalho ganhou `flex-wrap`, que não muda o desktop (tudo cabe numa linha) e quebra os controles para a linha de baixo em telas estreitas. O painel de demonstração usa `flex-wrap` nos botões; o enquadramento 9:16 é `max-w-[calc(100dvh_*_9_/_16)]`, que em telas estreitas é maior que a largura disponível, então o console ocupa a largura toda sem rolagem horizontal. Classe confirmada no CSS gerado pelo build (`max-width: 56.25dvh`).
  - Não verificável nesta VM (fica para 2.1): aparência real em 360 px, comportamento com leitor de tela e o modo de gravação no celular em vertical.

- [x] 1.9 Criar `apps/web/components/TypingIndicator.tsx`: bolha da assistente com três pontinhos animados (CSS `typing-bounce` em `apps/web/app/globals.css`, com `prefers-reduced-motion` desativando a animação e deixando os pontos estáticos); atualizar `apps/web/components/ChatConversation.tsx` para exibir o indicador desde o envio da mensagem (texto ou voz) até o início da revelação do primeiro trecho, sumindo quando a resposta começa a aparecer; e testes em `apps/web/components/TypingIndicator.test.tsx` (3 pontos, `aria-hidden`) e `apps/web/components/ChatConversation.test.tsx` (indicador aparece durante a espera do `/chat`, continua visível durante a síntese do primeiro trecho, aparece no fluxo de voz durante a transcrição, some quando a resposta começa, não aparece durante a gravação)

  Adição durante a implementação, por sugestão do Wesley em 2026-12-09 ("Não era legal aparecer algo mais ou menos como esses tres pontinhos animados enquanto o user aguarda a resposta da IA?", referenciando o indicador do Gemini), aprovada por ele ("Pode adicionar os pontinhos"). Acessibilidade: o indicador é `aria-hidden` porque a espera já é anunciada pela linha de estado (`role="status"`, "Processando…") — um segundo anúncio ao vivo duplicaria a informação; os pontos são puramente visuais.

## 2. Verificação de ponta a ponta no navegador real (Wesley)

- [ ] 2.1 Após o `git pull`, subir backend e frontend e verificar num navegador real com microfone: ativar o modo de gravação (a tela entra em tela cheia, a faixa de status, o rodapé e o botão de tela cheia somem, o indicador "Gravando" aparece e o console fica enquadrado em 9:16); clicar numa sugestão do painel de demonstração (a mensagem é enviada e a assistente responde com voz e texto sincronizados); verificar o indicador de espera — a bolha com os três pontinhos animados aparece enquanto a assistente pensa (texto e voz) e some quando a resposta começa a aparecer; sair da tela cheia pelo Esc (o modo de gravação continua ativo) e desativar a gravação pelo botão (a tela volta ao normal e sai da tela cheia); conferir a interface no celular em formato vertical (console enquadrado, sem rolagem horizontal, botões com tamanho de toque adequado); registrar o que foi observado, sem inventar valores

## 3. Documentação e verificação final

- [x] 3.1 Atualizar o `README.md` com o modo de gravação, o enquadramento 9:16 e o fluxo de demonstração; atualizar o `ARCHITECTURE.md` se a estrutura do frontend mudar de forma relevante
- [x] 3.2 Executar a sequência completa de verificação (tipos, lint, format, testes de frontend e backend, build) e verificar que todos os comandos terminam com sucesso

## Verificação local (2026-12-09)

- Backend (Pytest): **92 passed** (sem mudanças no backend).
- Frontend (Vitest): **80 passed** em 13 arquivos (62 da baseline + 18 novos: helper de tela cheia 4, roteiro de demonstração 2, botão de gravação 3, painel de demonstração 3, conversa 3, página 3).
- `typecheck`: OK · `lint`: OK · `format:check`: OK · `build:web`: OK.
- Ajustes durante a implementação: o teste de envio de sugestão precisou olhar só o histórico (o texto da fala aparece também no botão de sugestão); o `format:check` exigiu ajuste de formatação em 2 arquivos de teste; a auditoria de acessibilidade (tarefa 1.8) adicionou `flex-wrap` ao cabeçalho para telas de 360 px em modo de gravação; a classe de enquadramento 9:16 foi confirmada no CSS gerado pelo build (`max-width: 56.25dvh`).

## Verificação local da adição do indicador de espera (2026-12-09, tarefa 1.9)

- Backend (Pytest): **92 passed** (sem mudanças no backend).
- Frontend (Vitest): **85 passed** em 14 arquivos (80 da baseline + 5 novos: indicador 2, conversa 3 — aparece durante a espera do `/chat`, continua visível durante a síntese do primeiro trecho, aparece no fluxo de voz durante a transcrição).
- `typecheck`: OK · `lint`: OK · `format:check`: OK · `build:web`: OK.
- Ajustes durante a implementação: o `format:check` exigiu ajuste de formatação em `ChatConversation.test.tsx`; a animação dos pontos é só CSS (`typing-bounce` em `globals.css`, desativada sob `prefers-reduced-motion`), então não há teste de animação em jsdom — a regra de movimento reduzido é verificada por inspeção do CSS.

## Workflow follow-up

- Arquivar a change após a verificação 2.1 no navegador real, movendo-a para `openspec/changes/archive/` e promovendo as especificações para `openspec/specs/`.
- Verificar o resultado arquivado antes de iniciar a próxima change.

## Verificação parcial em 19/12/2026

No Chromium do Fedora, o modo entrou em tela cheia com largura 506 px para altura 900 px. Esc preservou a gravação e a saída restaurou o rodapé. Corrigido corte do formulário pelo painel de sugestões. Verificado em 360×680, 360×780, 390×844 e 1280×800. A sugestão exibiu três pontos. O teste com o backend real recebeu 200 para chat e síntese, mas excedeu 150 s até o repouso sob carga simultânea. A verificação final com microfone de Wesley continua aberta.

Em nova execução com o backend real, a conversa por texto no modo Reels concluiu com chat e síntese HTTP 200, duas mensagens, nenhum alerta da conversa e restauração do rodapé. A gravação manual fora do modo Reels com frase sintética também concluiu. Falta avaliação audiovisual de Wesley.
