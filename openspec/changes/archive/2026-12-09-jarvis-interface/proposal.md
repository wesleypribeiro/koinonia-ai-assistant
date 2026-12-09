# Proposal — jarvis-interface

## Why

A conversa por voz e texto funciona de ponta a ponta, verificada no Fedora: transcrição, LLM, síntese com a voz RVC, reprodução segmentada com indicadores de latência e tela de status do provedor. Mas a interface ainda é a tela genérica do scaffold do Next.js — uma coluna clara com título, cartão de status e lista de mensagens. Ela não transmite o que o projeto é, e não serve para o objetivo inicial do projeto: gravar um Reels demonstrando desenvolvimento e IA de forma visualmente impressionante.

O que falta, em ordem de impacto para o Reels:

1. **Não há identidade visual.** A interface não parece um assistente de IA futurista: não há esfera, não há console, não há reação ao áudio. Num vídeo, a tela atual se lê como um formulário qualquer.
2. **Não há esfera animada.** O elemento central do Reels — a esfera que reage à voz — não existe. Uma animação decorativa não basta: ela precisa reagir ao áudio real do microfone e da reprodução, ou o vídeo mente sobre o que o aplicativo faz.
3. **Não há modo tela cheia.** Para gravar, o navegador precisa sumir da tela; hoje não há como entrar em tela cheia pelo aplicativo.
4. **O histórico não é uma área própria.** As mensagens ficam numa lista simples sem rolagem dedicada nem rolagem automática para a mais recente — numa conversa longa, a mensagem nova some para baixo sem a tela acompanhar.
5. **A interface não foi pensada para o celular.** O Reels é vertical; a interface precisa funcionar bem numa tela estreita, com alvos de toque grandes e sem rolagem horizontal.

## What Changes

- **Layout console JARVIS** na página inicial: tema escuro fixo (fundo azul-noite quase preto, acento ciano), coluna única centralizada, mobile-first. A esfera fica no centro como elemento principal; abaixo dela, o estado da conversa (Ouvindo… / Processando… / Falando…), os indicadores de latência, o histórico da sessão e, fixo embaixo, o compositor (campo de texto + botão de gravação). O título do projeto, a faixa de status do provedor e a URL do backend continuam na página, adaptados ao console.
- **Esfera animada (`AudioOrb`) reagindo ao áudio real**: anéis concêntricos e núcleo com brilho ciano cuja escala e intensidade seguem o nível de áudio medido em tempo real. A medição usa Web Audio `AnalyserNode`: do `MediaStream` do microfone enquanto grava, e do elemento `Audio` que reproduz a resposta enquanto fala. Sem áudio, a esfera fica estática no estado base; com `prefers-reduced-motion`, a animação é desativada. Nada de animação decorativa desconectada do áudio.
- **Nível de áudio como módulo próprio (`lib/audio-level.ts`)**: `createMicrophoneLevelSource(stream)` e `createElementLevelSource(element)`, com cálculo de RMS (0 a 1) suavizado por média móvel exponencial e piso de silêncio. O cálculo de nível é uma função pura, testável sem Web Audio.
- **Histórico da sessão visível**: a lista de mensagens vira uma área rolável dedicada, com rolagem automática para a mensagem mais recente e rótulo acessível. Nada muda no comportamento do histórico (vive na memória da sessão, é enviado ao LLM, é limpo ao recarregar) — só a apresentação.
- **Modo tela cheia (`FullscreenToggle`)**: botão no cabeçalho alterna a Fullscreen API (`requestFullscreen` / `exitFullscreen`), com estado sincronizado pelo evento `fullscreenchange` (sair com Esc atualiza o botão). Sem dependência nova.
- **Tela de status do provedor como faixa compacta**: o `ProviderStatus` continua com o mesmo comportamento (consulta ao `/health`, atualização manual, motivo explícito), mas passa a ser exibido como uma faixa compacta no cabeçalho do console, em vez do cartão grande acima da conversa.
- **Acessibilidade e responsividade**: alvos de toque de no mínimo 44×44 px, foco visível, contraste de texto de no mínimo 4,5:1 no console escuro, rótulos em todos os controles, `aria-live` nos avisos, `prefers-reduced-motion` respeitado e layout sem rolagem horizontal em telas de 360 px de largura. Auditoria feita com as skills `ui-ux-pro-max`, `web-design-guidelines` e `frontend-design`.
- Tudo o que já funciona é preservado: conversa por texto e voz, reprodução segmentada, indicadores de latência, aviso de voz padrão e tratamento de erros, com os mesmos testes existentes passando.
- Testes automatizados com mocks para tudo que é novo — nenhum teste SHALL exigir microfone, alto-falante ou navegador real.
- Documentação atualizada: o `README.md` passa a descrever a interface JARVIS, a esfera e o modo tela cheia.

## Capabilities

### New Capabilities

- `interface-jarvis`: layout console JARVIS, esfera animada reagindo ao áudio real, histórico da sessão visível, modo tela cheia, acessibilidade e responsividade do console.

### Modified Capabilities

- `selecao-provedor-voz`: a tela de status do provedor passa a ser exibida como faixa compacta no cabeçalho do console JARVIS; o conteúdo (provedor, modelo, disponibilidade, motivo) e o comportamento (consulta ao carregar, atualização manual) não mudam.

## Impact

- **Código alterado:** frontend — `apps/web/lib/audio-level.ts` (novo, fontes de nível de áudio com Web Audio), `apps/web/components/AudioOrb.tsx` (novo), `apps/web/components/FullscreenToggle.tsx` (novo), `apps/web/components/ChatConversation.tsx` (integração da esfera, das fontes de nível e do histórico rolável), `apps/web/components/ProviderStatus.tsx` (faixa compacta), `apps/web/app/page.tsx` (layout console), `apps/web/app/globals.css` (animações da esfera e `prefers-reduced-motion`). Testes em `apps/web/lib/audio-level.test.ts` (novo), `apps/web/components/AudioOrb.test.tsx` (novo), `apps/web/components/FullscreenToggle.test.tsx` (novo), `ChatConversation.test.tsx` e `page.test.tsx`. Backend: nenhuma mudança.
- **Dependências novas:** nenhuma. A animação usa CSS (`transform`/`opacity`); o nível de áudio usa a Web Audio API do navegador.
- **Sistemas afetados:** somente a interface da conversa. Nenhuma mudança de contrato com o backend.
- **Pré-requisitos para a aplicação:** nenhum insumo novo.

## Nota sobre aprovação

Wesley dispensou a aprovação desta proposta em 2026-12-08 ("pode começar direto", no mesmo esquema da `voice-provider-selection`). A proposta, o design, as tasks e os deltas de spec foram escritos antes do código de implementação, como exige o SDD, mas a implementação começa sem esperar aprovação.

## Impacto da não aprovação

Não aplicável — a aprovação foi dispensada por Wesley. Sem esta change, a interface continuaria sendo a tela genérica do scaffold, sem esfera, sem modo tela cheia e sem identidade visual para o Reels.
