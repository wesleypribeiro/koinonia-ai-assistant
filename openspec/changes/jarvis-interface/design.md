# Design — jarvis-interface

## Context

Ver `proposal.md` — Why. Estado atual: `voice-provider-selection` arquivada em 2026-12-08, verificada no Fedora. A página inicial é o layout do scaffold: título, cartão `ProviderStatus`, `ChatConversation` com lista de mensagens simples e compositor. O backend não muda nesta change. As skills de design instaladas em `~/workspace/custom-skills/` foram lidas antes de desenhar: `ui-ux-pro-max` (busca de sistema de design + `references/pro-rules.md`), `web-design-guidelines` (`references/command.md`) e `frontend-design`.

Observação sobre a busca de design: a busca de sistema de design da `ui-ux-pro-max` para "AI voice assistant futuristic dark JARVIS" retornou uma paleta vermelha/azul que não combina com o brief. A paleta foi descartada — o brief fixa a direção (JARVIS, escuro, ciano) e, como manda a skill `frontend-design`, a direção fixada pelo brief vence. Os tokens abaixo são uma escolha deliberada para este brief, não um padrão genérico.

## Design plan (dois passes, skill frontend-design)

**Plano de tokens — base: console escuro JARVIS, acento ciano:**
- Fundo: `#05080f` (azul-noite quase preto); painel: `#0a1220`; borda: ciano a 25% de opacidade.
- Acento: ciano `#22d3ee` (Tailwind `cyan-400`); brilho da esfera em `rgba(34, 211, 238, …)`.
- Texto: `#e6f1f8` (principal), `#8fa3b8` (secundário). Contraste do texto principal sobre o fundo: acima de 14:1; do secundário: acima de 7:1 — ambos acima do mínimo de 4,5:1.
- Tipografia: Geist (já carregada no app); sem fonte nova. Escala existente do app.
- Layout: coluna única centralizada, `max-w-2xl`, mobile-first. A esfera é o único elemento memorável; todo o resto é quieto e disciplinado.

**Revisão do plano contra o brief:** o plano é específico deste brief (console escuro + esfera ciano reagindo ao áudio + formato vertical para o Reels). Não é o padrão "fundo quase preto com um acento ácido" aplicado a qualquer projeto: o acento ciano é o do JARVIS, a esfera é o elemento central exigido pelo brief e o layout vertical é exigido pelo Reels. Nenhuma parte foi mantida por ser o padrão genérico.

## Goals / Non-Goals

**Goals:**

- A página inicial parece um console de assistente de IA: escuro, com a esfera no centro.
- A esfera reage ao áudio real — microfone enquanto grava, reprodução enquanto fala — e fica estática sem áudio.
- O histórico da sessão é uma área rolável visível, que acompanha a mensagem mais recente.
- O modo tela cheia funciona pelo botão do aplicativo e pelo Esc do navegador.
- A interface funciona no celular (tela estreita, toque) e passa na auditoria de acessibilidade das skills.
- Tudo o que já funciona continua funcionando, com os mesmos testes passando.

**Non-Goals:**

- Fluxo de gravação do Reels (change `reels-recording`, posterior): aqui é só o modo tela cheia.
- Validação formal de benchmarks com entradas diferentes.
- Provedor Colab (removido do desenvolvimento) ou qualquer mudança no backend.
- Streaming de áudio em tempo real (WebSocket ou SSE).
- Tema claro alternativo para o console: o console JARVIS é escuro por definição.
- Nova dependência de animação (Motion/Framer Motion não está instalado; CSS basta).

## Decisions

### 1. Console escuro fixo, coluna única, mobile-first

**Decisão:** a página inicial passa a ser um console escuro fixo (fundo `#05080f`, texto claro), em coluna única centralizada com `max-w-2xl` e `min-h-dvh`. Ordem de cima para baixo: cabeçalho (título + botão de tela cheia), faixa compacta de status do provedor, esfera central, linha de estado e latência, histórico rolável (`flex-1`, `overflow-y-auto`) e compositor fixo no fim da coluna. Padding inferior com `env(safe-area-inset-bottom)`.

**Racional:** o JARVIS é um console escuro; um tema claro alternativo dobraria o trabalho sem benefício para o Reels, que é gravado em tela escura. A coluna única funciona em desktop e em 360 px de largura, e já é o formato vertical que o Reels usa. O contraste do console escuro passa em 4,5:1 nos dois modos de preferência do sistema, porque o console não depende do `prefers-color-scheme`.

**Alternativas consideradas:**
- Manter o layout claro atual e só trocar as cores do cartão — rejeitado: não entrega a identidade JARVIS nem o formato de gravação.
- Tema claro e escuro para o console — rejeitado: dobra o trabalho de tokens e testes sem benefício demonstrado; o Reels é escuro.

### 2. Esfera como componente visual puro, com a fonte de nível separada

**Decisão:** novo componente `AudioOrb` em `apps/web/components/AudioOrb.tsx`, que recebe `state` (`idle` | `listening` | `processing` | `speaking`) e `getLevel: () => number` (função estável do pai que lê a fonte de áudio ativa). A esfera aplica escala e brilho por `requestAnimationFrame`, escrevendo direto no `style` do elemento (sem re-render do React por quadro). O mapeamento nível → estilo é uma função pura exportada (`levelToOrbStyle`), testável sem `requestAnimationFrame`. A fonte de nível vive em `apps/web/lib/audio-level.ts` e é independente da esfera.

**Racional:** separar a medição (Web Audio, com estado mutável) da apresentação (React) mantém os dois testáveis isoladamente e evita re-renderizar a conversa inteira a cada quadro de animação — o que seria caro com um histórico longo. A esfera é o único elemento com animação contínua; todo o resto usa transições CSS normais.

**Alternativas consideradas:**
- Nível de áudio como estado React (`setLevel` a cada quadro) — rejeitado: re-renderiza a conversa inteira a 60 fps.
- Canvas 2D para a esfera — rejeitado: mais código e mais difícil de testar e de tornar acessível; DOM + CSS cobre anéis, brilho e escala.
- Animação decorativa com temporizador, sem medir o áudio — rejeitado: violaria o requisito de reagir ao áudio real.

### 3. Nível de áudio com Web Audio Analyser e RMS suavizado

**Decisão:** `lib/audio-level.ts` expõe `AudioLevelSource` (`getLevel(): number`, `close(): void`), `createMicrophoneLevelSource(stream)` (via `MediaStreamAudioSourceNode` + `AnalyserNode`) e `createElementLevelSource(element)` (via `MediaElementAudioSourceNode` + `AnalyserNode`, com o analisador ligado à saída para o áudio continuar audível). O nível é o RMS dos dados de domínio de tempo (`getByteTimeDomainData`), normalizado para 0–1, suavizado por média móvel exponencial e com piso de silêncio (RMS abaixo de 0,01 vira 0). A criação do `AudioContext` é tolerante: se a API não existe ou a criação falha, a fonte devolve nível 0 em vez de quebrar a conversa.

**Racional:** o `AnalyserNode` é a forma padrão de medir o nível real do áudio no navegador, sem dependência. O RMS suavizado evita o tremor visual de valores crus por quadro; o piso de silêncio evita que o ruído de fundo faça a esfera pulsar no silêncio. A tolerância a falhas garante que a conversa funciona mesmo num navegador sem Web Audio.

**Alternativas consideradas:**
- Medir o nível pelo `MediaRecorder` (`ondataavailable`) — rejeitado: os dados chegam em blocos, com latência alta demais para animação.
- Analisar o blob de áudio após a gravação — rejeitado: só dá o nível depois, não em tempo real.

### 4. Histórico rolável com rolagem automática

**Decisão:** a lista de mensagens vira uma região rolável dedicada (`flex-1`, `overflow-y-auto`, `aria-label="Histórico da sessão"`), com um `useEffect` que rola para o fim (`scrollTop = scrollHeight`) sempre que as mensagens mudam. Sem virtualização: uma sessão típica tem poucas dezenas de mensagens e a virtualização seria overengineering.

**Racional:** numa conversa longa, a mensagem nova precisa estar visível sem o usuário rolar manualmente — e num vídeo, o histórico precisa estar na tela. A rolagem automática é o comportamento esperado de um chat.

**Alternativas consideradas:**
- Manter a lista sem rolagem própria (a página inteira rola) — rejeitado: o compositor sairia da tela e a esfera perderia o enquadramento em telas pequenas.
- Virtualizar a lista — rejeitado: overengineering para o volume de uma sessão.

### 5. Tela cheia com a Fullscreen API, sem dependência

**Decisão:** novo componente `FullscreenToggle` em `apps/web/components/FullscreenToggle.tsx`: um `<button>` com `aria-pressed` e rótulo visível ("Tela cheia" / "Sair da tela cheia"), que chama `document.documentElement.requestFullscreen()` ou `document.exitFullscreen()` e sincroniza o estado com o evento `fullscreenchange` (sair com Esc atualiza o botão). Ícone SVG inline com `aria-hidden="true"`. Chamadas guardadas (`typeof ... === "function"`) para não quebrar onde a API não existe.

**Racional:** a Fullscreen API é nativa, sem dependência, e o botão é o único caminho do aplicativo para o modo de gravação. Sincronizar por evento cobre a saída pelo Esc, que não passa pelo botão.

**Alternativas consideradas:**
- CSS "tela cheia" simulada (esconder o chrome com `100dvh`) — rejeitado: não remove a barra do navegador, que é o que a gravação precisa.
- Biblioteca de fullscreen — rejeitado: uma API nativa de duas chamadas não justifica dependência.

### 6. ProviderStatus como faixa compacta, mesmo comportamento

**Decisão:** o `ProviderStatus` continua consultando o `/health` ao montar, com atualização manual e motivo explícito, mas o visual passa de cartão grande a faixa compacta no cabeçalho do console (provedor, modelo e disponibilidade numa linha, com o botão "Atualizar"). O comportamento e os testes de comportamento não mudam.

**Racional:** o status continua visível, mas sem roubar a altura da esfera e do histórico, que são o foco da tela. Separar apresentação de comportamento é exatamente o que o componente já faz.

**Alternativas consideradas:**
- Manter o cartão grande acima da conversa — rejeitado: empurra a esfera para baixo em telas pequenas.
- Esconder o status atrás de um menu — rejeitado: esconde informação que o usuário precisa ver durante a conversa.

### 7. Acessibilidade aplicada desde o desenho

**Decisão:** alvos de toque de no mínimo 44×44 px (botões de gravação, envio e tela cheia); foco visível com `focus-visible:ring`; rótulos em todos os controles (`aria-label` nos botões de ícone, `label` no campo de texto); `aria-live="polite"` nos avisos; a esfera é `role="img"` com `aria-label` do estado ("Esfera da assistente — ouvindo" etc.); cor nunca é o único indicador de estado (a linha de texto "Ouvindo… / Falando…" acompanha a esfera); `prefers-reduced-motion` desativa as animações da esfera (CSS e o loop de nível) e qualquer transição longa.

**Racional:** segue as regras de prioridade 1 e 2 da `ui-ux-pro-max` (acessibilidade e toque) e as regras de acessibilidade, foco e animação da `web-design-guidelines`. A auditoria final desta change usa o checklist dessas skills.

**Alternativas consideradas:**
- Deixar a acessibilidade para uma revisão posterior — rejeitado: refazer a interface depois custa mais que aplicar desde o desenho.

### 8. Testes com mocks, sem microfone nem navegador real

**Decisão:** `lib/audio-level.ts` — testes da função pura de RMS (silêncio → 0, seno em escala cheia → ~0,7, valores acima do teto clampados) e da fábrica com um `AudioContext` falso injetável (sem `AudioContext` real). `AudioOrb` — testes do mapeamento nível → estilo e do `aria-label` por estado, com `matchMedia` falso para `prefers-reduced-motion`. `FullscreenToggle` — testes com `requestFullscreen`/`exitFullscreen` falsos e evento `fullscreenchange`. `ChatConversation` — os testes existentes continuam passando (o `AudioContext` não existe no jsdom e a criação da fonte de nível é tolerante); testes novos verificam que a esfera está presente com o estado correto enquanto grava e fala, e que o histórico tem `aria-label` e rola para o fim. `page.test.tsx` — atualizado para o novo layout (título, faixa de status, botão de tela cheia, URL do backend).

**Racional:** segue o padrão de testes já usado nas changes anteriores e mantém a suíte executável nesta VM. A verificação da esfera com áudio real e do modo tela cheia fica para o navegador real (tarefa 3.1, feita por Wesley).

## Risks / Trade-offs

- **A esfera só pode ser validada com áudio real num navegador real** → Mitigação: a medição é uma função pura testada, e a tarefa 3.1 no navegador real (microfone + reprodução) é o critério de aceitação; sem ela, a change não é arquivada.
- **O `AudioContext` pode nascer suspenso (política de autoplay)** → Mitigação: `resume()` é chamado na criação da fonte; se continuar suspenso, o nível fica 0 e a esfera fica estática — a conversa não quebra.
- **Um elemento `Audio` só aceita um `MediaElementAudioSourceNode`** → Mitigação: cada trecho cria um elemento novo, então cada fonte de nível é criada uma vez por elemento e fechada no fim da reprodução.
- **Escrever no DOM por `requestAnimationFrame` fora do React** → Mitigação: só o `style` da esfera é tocado; o estado React da conversa não é afetado, e o loop é cancelado ao desmontar.
- **Console escuro fixo ignora o `prefers-color-scheme` claro** → Mitigação: decisão deliberada e documentada (decisão 1); o contraste do console passa em 4,5:1 independentemente da preferência do sistema.

## Migration Plan

Não há migração de dados. Rollback é reverter os dois commits desta change: a interface volta ao layout do scaffold, sem esfera e sem modo tela cheia.

## Open Questions

- Nenhuma. O comportamento da conversa, dos endpoints e do provedor local foi verificado nas changes anteriores; a re-verificação da esfera e da tela cheia no navegador real é a tarefa 3.1.
