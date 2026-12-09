# Tasks — reels-recording

> Aprovação dispensada por Wesley em 2026-12-09 ("Sim, por favor", no mesmo esquema das changes anteriores). A proposta, o design e os deltas de spec foram escritos antes do código de implementação. Nenhuma tarefa implementa captura de vídeo no navegador (`MediaRecorder`, upload ou edição), qualquer mudança no backend ou o provedor Colab (removido do desenvolvimento).

## 1. Frontend — modo de gravação, enquadramento 9:16 e fluxo de demonstração

- [ ] 1.1 Criar `apps/web/lib/fullscreen.ts` com `enterFullscreen()` e `exitFullscreen()` — chamadas guardadas à Fullscreen API (`typeof ... === "function"`), que silenciam a falha e devolvem `Promise<void>`; e testes em `apps/web/lib/fullscreen.test.ts` com `document` falso (API presente, API ausente, falha na chamada)
- [ ] 1.2 Atualizar `apps/web/components/FullscreenToggle.tsx` para usar o helper de `lib/fullscreen.ts`, sem mudar o comportamento (sincronização por `fullscreenchange`, `aria-pressed`, rótulo visível); atualizar `apps/web/components/FullscreenToggle.test.tsx` se necessário
- [ ] 1.3 Criar `apps/web/components/RecordingToggle.tsx`: botão com `aria-pressed` e rótulo visível ("Gravar Reels" / "Parar gravação"), que chama `onToggle`; e testes em `apps/web/components/RecordingToggle.test.tsx` (rótulo e `aria-pressed` por estado, chamada de `onToggle`)
- [ ] 1.4 Criar `apps/web/lib/demo-script.ts` com a lista fixa `DEMO_SUGGESTIONS: string[]` (5 falas em português brasileiro — apresentação, capacidades, o que é um modelo RVC, piada curta, curiosidade sobre o espaço) e testes em `apps/web/lib/demo-script.test.ts` (5 falas, não vazias)
- [ ] 1.5 Criar `apps/web/components/DemoScript.tsx`: painel com rótulo de seção e um botão por sugestão, que chama `onSelect(text)` ao clicar; botões desativados quando `disabled` é verdadeiro; e testes em `apps/web/components/DemoScript.test.tsx` (clique chama `onSelect` com o texto, botões desativados quando ocupado)
- [ ] 1.6 Atualizar `apps/web/components/ChatConversation.tsx`: receber a prop `recording: boolean` e renderizar o painel de demonstração só em modo de gravação, ligando `onSelect` ao `sendMessage` existente; atualizar `apps/web/components/ChatConversation.test.tsx` (painel ausente fora do modo de gravação, presente em modo de gravação, sugestão envia a mensagem)
- [ ] 1.7 Atualizar `apps/web/app/page.tsx`: estado `recording` na página, com o botão de gravação no cabeçalho (ao lado do botão de tela cheia) e o indicador "Gravando" (ponto vermelho `aria-hidden` + texto, nunca só a cor); em modo de gravação, a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia NÃO são renderizados, o título continua visível, o console ganha `max-w-[calc(100dvh*9/16)]` centralizado e ativar a gravação chama `enterFullscreen()` (desativar chama `exitFullscreen()`); sair da tela cheia pelo Esc NÃO desativa o modo de gravação; atualizar `apps/web/app/page.test.tsx`
- [ ] 1.8 Auditoria de acessibilidade e responsividade do modo de gravação com as skills `ui-ux-pro-max`, `web-design-guidelines` e `frontend-design`: contraste ≥ 4,5:1, alvos de toque ≥ 44×44 px, foco visível, rótulos em todos os controles novos, `prefers-reduced-motion` respeitado (o ponto do indicador não pulsa sob movimento reduzido), enquadramento 9:16 sem rolagem horizontal em 360 px; registrar o resultado da auditoria aqui

## 2. Verificação de ponta a ponta no navegador real (Wesley)

- [ ] 2.1 Após o `git pull`, subir backend e frontend e verificar num navegador real com microfone: ativar o modo de gravação (a tela entra em tela cheia, a faixa de status, o rodapé e o botão de tela cheia somem, o indicador "Gravando" aparece e o console fica enquadrado em 9:16); clicar numa sugestão do painel de demonstração (a mensagem é enviada e a assistente responde com voz e texto sincronizados); sair da tela cheia pelo Esc (o modo de gravação continua ativo) e desativar a gravação pelo botão (a tela volta ao normal e sai da tela cheia); conferir a interface no celular em formato vertical (console enquadrado, sem rolagem horizontal, botões com tamanho de toque adequado); registrar o que foi observado, sem inventar valores

## 3. Documentação e verificação final

- [ ] 3.1 Atualizar o `README.md` com o modo de gravação, o enquadramento 9:16 e o fluxo de demonstração; atualizar o `ARCHITECTURE.md` se a estrutura do frontend mudar de forma relevante
- [ ] 3.2 Executar a sequência completa de verificação (tipos, lint, format, testes de frontend e backend, build) e verificar que todos os comandos terminam com sucesso

## Workflow follow-up

- Arquivar a change após a verificação 2.1 no navegador real, movendo-a para `openspec/changes/archive/` e promovendo as especificações para `openspec/specs/`.
- Verificar o resultado arquivado antes de iniciar a próxima change.
