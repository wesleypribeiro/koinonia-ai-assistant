# Tasks — jarvis-interface

> Aprovação dispensada por Wesley em 2026-12-08 ("pode começar direto", no mesmo esquema da `voice-provider-selection`). A proposta, o design e os deltas de spec foram escritos antes do código de implementação. Nenhuma tarefa implementa o fluxo de gravação do Reels (change `reels-recording`, posterior), o provedor Colab (removido do desenvolvimento) ou qualquer mudança no backend.

## 1. Frontend — esfera, nível de áudio, histórico e tela cheia

- [ ] 1.1 Criar `apps/web/lib/audio-level.ts` com `AudioLevelSource` (`getLevel(): number`, `close(): void`), `createMicrophoneLevelSource(stream)` e `createElementLevelSource(element)`, usando Web Audio `AnalyserNode`, RMS normalizado 0–1 com média móvel exponencial e piso de silêncio; a criação é tolerante (sem Web Audio, o nível é 0 e a conversa não quebra); e testes em `apps/web/lib/audio-level.test.ts` com a função pura de RMS e um `AudioContext` falso injetável
- [ ] 1.2 Criar `apps/web/components/AudioOrb.tsx`: anéis concêntricos e núcleo ciano cuja escala e brilho seguem o nível de áudio via `requestAnimationFrame` com escrita direta no DOM (sem re-render por quadro); `role="img"` com `aria-label` do estado (`idle` | `listening` | `processing` | `speaking`); `prefers-reduced-motion` desativa a animação; mapeamento nível → estilo como função pura exportada (`levelToOrbStyle`); e testes em `apps/web/components/AudioOrb.test.tsx` (mapeamento, `aria-label` por estado, `prefers-reduced-motion`)
- [ ] 1.3 Atualizar `apps/web/components/ChatConversation.tsx`: integrar a esfera (fonte de nível do microfone enquanto grava, fonte de nível do elemento de áudio enquanto reproduz), exibir a esfera acima da linha de estado, transformar a lista de mensagens em área rolável dedicada (`aria-label="Histórico da sessão"`) com rolagem automática para a mensagem mais recente, manter a reprodução segmentada, os indicadores de latência, o aviso de voz padrão e o tratamento de erros; atualizar `apps/web/components/ChatConversation.test.tsx`
- [ ] 1.4 Criar `apps/web/components/FullscreenToggle.tsx`: botão com `aria-pressed` e rótulo visível que alterna a Fullscreen API e sincroniza o estado com o evento `fullscreenchange`; e testes em `apps/web/components/FullscreenToggle.test.tsx` com Fullscreen API falsa
- [ ] 1.5 Atualizar `apps/web/components/ProviderStatus.tsx` para faixa compacta no cabeçalho do console, sem mudar o comportamento (consulta ao `/health`, atualização manual, motivo explícito); atualizar `apps/web/components/ProviderStatus.test.tsx` se necessário
- [ ] 1.6 Atualizar `apps/web/app/page.tsx` para o layout console JARVIS (tema escuro fixo, coluna única mobile-first, cabeçalho com título e botão de tela cheia, faixa de status, conversa e URL do backend no rodapé) e `apps/web/app/globals.css` com as animações da esfera e o `prefers-reduced-motion`; atualizar `apps/web/app/page.test.tsx`
- [ ] 1.7 Auditoria de acessibilidade e responsividade com as skills `ui-ux-pro-max` (`references/pro-rules.md`, checklist de entrega), `web-design-guidelines` (`references/command.md`) e `frontend-design`: contraste ≥ 4,5:1, alvos de toque ≥ 44×44 px, foco visível, rótulos em todos os controles, `prefers-reduced-motion` respeitado, sem rolagem horizontal em 360 px; registrar o resultado da auditoria aqui

## 2. Verificação de ponta a ponta no navegador real (Wesley)

- [ ] 2.1 Após o `git pull`, subir backend e frontend e verificar num navegador real com microfone: a esfera pulsa com a voz do microfone enquanto grava e com a voz da assistente enquanto fala, e fica estática no silêncio; entrar e sair da tela cheia pelo botão e pelo Esc; conferir o histórico rolando até a mensagem mais recente numa conversa longa; conferir a interface no celular (formato vertical, sem rolagem horizontal, botões com tamanho de toque adequado); registrar o que foi observado, sem inventar valores

## 3. Documentação e verificação final

- [ ] 3.1 Atualizar o `README.md` com a interface JARVIS, a esfera reagindo ao áudio real e o modo tela cheia; atualizar o `ARCHITECTURE.md` se a estrutura do frontend mudar de forma relevante
- [ ] 3.2 Executar a sequência completa de verificação (tipos, lint, format, testes de frontend e backend, build) e verificar que todos os comandos terminam com sucesso

## Workflow follow-up

- Arquivar a change após a verificação 2.1 no navegador real, movendo-a para `openspec/changes/archive/` e promovendo as especificações para `openspec/specs/`.
- Verificar o resultado arquivado antes de iniciar a próxima change.
