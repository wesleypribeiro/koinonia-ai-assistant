# Design — reels-recording

## Context

Ver `proposal.md` — Why. Estado atual: `jarvis-interface` arquivada em 2026-12-09, verificada no navegador real, com a sincronização texto/áudio; `benchmark-validation` arquivada em 2026-12-09. A página inicial é o console JARVIS: cabeçalho (título + botão de tela cheia), faixa de status do provedor, esfera, linhas de estado e latência, histórico rolável e compositor. O backend não muda nesta change. A skill `frontend-design` foi lida antes de desenhar: o brief fixa a direção (console JARVIS escuro, ciano) e esta change é uma variação desse console — não uma identidade nova. Os tokens existentes (`#05080f`, `#0a1220`, ciano `#22d3ee`) são mantidos; nada de paleta nova.

## Design plan (dois passes, skill frontend-design)

**Plano de tokens — base: console JARVIS existente, sem identidade nova:**
- Fundo: `#05080f`; painel: `#0a1220`; acento: ciano `#22d3ee`; texto: `#e6f1f8` / `#8fa3b8`. Nenhum token novo: o modo de gravação é o mesmo console, com menos elementos na tela — não um tema novo.
- Tipografia: Geist (já carregada); sem fonte nova. O indicador "Gravando" usa o texto do app, sem rótulo em caixa alta.
- Layout: em modo de gravação, o console vira uma coluna vertical 9:16 centralizada, com barras pretas laterais; fora dele, o layout atual não muda. A esfera continua sendo o único elemento memorável; o painel de demonstração é quieto (botões discretos, sem cartão chamativo).

**Revisão do plano contra o brief:** o plano é específico deste brief (preparar a tela do console JARVIS para um Reels 9:16). Não é o padrão genérico "fundo quase preto com um acento ácido": o console já existe e foi verificado; esta change só remove o que não deve aparecer no vídeo e enquadra o que fica. Nenhuma parte foi mantida por ser o padrão genérico.

## Goals / Non-Goals

**Goals:**

- Ativar o modo de gravação esconde tudo que não deve aparecer no vídeo e enquadra o console em 9:16.
- O fluxo de demonstração aparece na tela só em modo de gravação, com falas que mostram conversa por voz, voz personalizada e conhecimento da assistente.
- Ativar a gravação entra em tela cheia; desativar sai dela; se a tela cheia falhar, a gravação continua funcionando.
- A gravação não depende de captura pelo navegador: a tela fica pronta para captura externa.
- Tudo o que já funciona continua funcionando, com os mesmos testes passando.

**Non-Goals:**

- Captura de vídeo no navegador (`MediaRecorder`), upload ou edição de vídeo.
- Contagem regressiva, temporizador de gravação ou marca d'água no vídeo.
- Roteiro de gravação fora da interface (o roteiro vive no painel de demonstração).
- Tema claro alternativo para o console.
- Qualquer mudança no backend ou no contrato com o backend.

## Decisions

### 1. Estado do modo de gravação na página, passado como prop à conversa

**Decisão:** o estado `recording: boolean` vive em `apps/web/app/page.tsx` e é passado como prop ao `ChatConversation`. A página renderiza condicionalmente (não só esconde com CSS) a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia — em modo de gravação eles não estão no DOM. O título continua visível. O `ChatConversation` renderiza o painel de demonstração só quando `recording` é verdadeiro.

**Racional:** renderização condicional é testável (`page.test.tsx` verifica a ausência dos elementos) e tira os elementos da árvore de acessibilidade — num vídeo, eles não existem; na página, também não devem existir. O estado na página é necessário porque o modo afeta elementos fora da conversa (cabeçalho, rodapé, enquadramento).

**Alternativas consideradas:**
- Esconder com CSS (`hidden`) mantendo os elementos no DOM — rejeitado: eles continuariam na árvore de acessibilidade e nos testes de presença; a gravação é um estado da página, não um estilo.
- Estado global (contexto) para o modo de gravação — rejeitado: overengineering para um boolean que só a página e a conversa usam; props bastam.

### 2. Enquadramento 9:16 por largura máxima da viewport

**Decisão:** em modo de gravação, o `<main>` recebe `max-w-[calc(100dvh*9/16)]` e `mx-auto`, com o fundo da página em preto. Fora do modo de gravação, o `<main>` não tem largura máxima própria (os filhos mantêm `max-w-2xl` como hoje). Em tela cheia num monitor 16:9, o console vira uma coluna vertical com barras pretas laterais. Num celular em formato vertical, a largura disponível é menor que `100dvh * 9 / 16` (o celular é mais alto que 9:16), então o console continua ocupando a largura toda.

**Racional:** a conta é a definição do formato 9:16 em função da altura da viewport, sem JavaScript e sem medir a tela. Não há como "forçar" 9:16 num monitor 16:9 sem barras laterais — as barras são o enquadramento correto, não um defeito.

**Alternativas consideradas:**
- `aspect-ratio: 9 / 16` com altura fixa no console — rejeitado: conflita com o `h-dvh` e o layout flexível do console (esfera + histórico + compositor).
- Deixar o enquadramento para o gravador de tela (cortar na edição) — rejeitado: o objetivo da change é a tela já sair enquadrada, sem edição.
- Largura fixa em pixels (ex.: 480 px) — rejeitado: não se adapta à altura da tela; em telas baixas, o console cortaria.

### 3. Helper de tela cheia compartilhado entre os dois botões

**Decisão:** novo módulo `apps/web/lib/fullscreen.ts` com `enterFullscreen()` e `exitFullscreen()` — chamadas guardadas (`typeof ... === "function"`), que silenciam a falha (ex.: sem gesto do usuário) e devolvem `Promise<void>`. O `FullscreenToggle` passa a usá-lo, e o botão de gravação também. O `FullscreenToggle` continua sincronizando seu estado pelo evento `fullscreenchange`.

**Racional:** a lógica de guarda da Fullscreen API já existia no `FullscreenToggle`; o modo de gravação precisa das mesmas chamadas. Duplicar as guardas em dois componentes é o tipo de duplicação que vira divergência — o helper é um módulo de 20 linhas, testável com um `document` falso.

**Alternativas consideradas:**
- Duplicar as chamadas guardadas no botão de gravação — rejeitado: duplicação da mesma lógica de guarda.
- O botão de gravação controlar o `FullscreenToggle` por ref — rejeitado: acopla dois componentes por ref para algo que é uma chamada de API.

### 4. Tela cheia como complemento, não pré-requisito, do modo de gravação

**Decisão:** ativar o modo de gravação chama `enterFullscreen()`; desativar chama `exitFullscreen()`. Se a chamada falhar, o modo de gravação continua ativo normalmente. Sair da tela cheia pelo Esc do navegador NÃO desativa o modo de gravação — o estado de gravação é independente do estado de tela cheia, e a captura é externa.

**Racional:** a gravação é um estado da interface (o que aparece na tela); a tela cheia é um estado do navegador. Acoplar os dois sentidos criaria surpresas: o usuário apertar Esc no meio da gravação não pode desmontar o enquadramento. O botão de gravação é o único caminho para sair do modo de gravação.

**Alternativas consideradas:**
- Esc sair da tela cheia E do modo de gravação — rejeitado: o Esc é do navegador, não do aplicativo; usá-lo para desfazer o estado da página surpreende quem está gravando.
- Exigir tela cheia para ativar a gravação (bloquear se falhar) — rejeitado: num celular, a tela já é vertical e a tela cheia nem sempre está disponível; bloquear a gravação por isso não faz sentido.

### 5. Painel de demonstração com falas fixas, dentro da conversa

**Decisão:** novo módulo `apps/web/lib/demo-script.ts` com a lista fixa `DEMO_SUGGESTIONS: string[]` (5 falas em português brasileiro) e novo componente `apps/web/components/DemoScript.tsx` — painel com rótulo "Sugestões para a demonstração" e um botão por fala. Clicar numa sugestão chama `onSelect(text)`, que o `ChatConversation` liga ao `sendMessage` existente. Os botões são desativados enquanto a conversa está ocupada (`busy`), como o campo de texto. O painel só é renderizado em modo de gravação.

Falas fixas (cada uma demonstra um aspecto do produto):
1. "Olá! Quem é você?" — apresentação e voz personalizada.
2. "O que você pode fazer por mim?" — capacidades da assistente.
3. "Me explica o que é um modelo de voz RVC." — conhecimento técnico, com resposta longa (mostra a reprodução segmentada e o texto sincronizado).
4. "Me conta uma piada curta." — personalidade, resposta curta e divertida.
5. "Me conta uma curiosidade sobre o espaço." — conhecimento geral, resposta média.

**Racional:** as falas são conteúdo fixo, versionado junto com a interface — o roteiro da demonstração vive no código, não na cabeça do Wesley. Ligar o clique ao `sendMessage` existente reutiliza todo o fluxo (LLM, síntese segmentada, sincronização, tratamento de erros) sem duplicar lógica. Desativar durante a fala evita mensagens sobrepostas, que o `sendMessage` já impede.

**Alternativas consideradas:**
- Falas editáveis ou carregadas de arquivo — rejeitado: overengineering; o roteiro é fixo e pequeno.
- Preencher o campo de texto em vez de enviar direto — rejeitado: um passo a mais na hora da gravação; enviar direto é o gesto que o vídeo precisa.
- Painel visível também fora do modo de gravação — rejeitado: fora da gravação, as sugestões são ruído na interface; o painel é do fluxo de demonstração.

### 6. O que fica visível em modo de gravação (e o que some)

**Decisão:** some: faixa de status do provedor, rodapé com a URL do backend, botão de tela cheia. Fica: título do projeto, indicador "Gravando", esfera, linhas de estado e latência, histórico, painel de demonstração e compositor. As linhas de estado e latência ficam visíveis de propósito: elas demonstram no vídeo que a assistente está ouvindo, processando e falando, e em quanto tempo — é parte da demonstração, não depuração.

**Racional:** o vídeo precisa mostrar o produto funcionando, não a infraestrutura dele. A URL do backend e o nome do modelo são informação técnica; a latência é o produto se apresentando. O título fica porque é a marca no vídeo.

**Alternativas consideradas:**
- Esconder também as linhas de latência — rejeitado: a latência é um dos diferenciais demonstrados no Reels (primeiro trecho tocando antes da síntese completa).
- Manter a faixa de status visível em modo de gravação — rejeitado: "Provedor: rvc-local, Modelo: Eric_Cartman_PTBR" é jargão técnico que não pertence ao vídeo.

### 7. Indicador "Gravando" com texto, nunca só cor

**Decisão:** em modo de gravação, o cabeçalho exibe um indicador com um ponto vermelho (`aria-hidden="true"`) e o texto "Gravando", e o botão de gravação passa a exibir "Parar gravação" com `aria-pressed={true}`. Fora do modo, o botão exibe "Gravar Reels" com `aria-pressed={false}`.

**Racional:** segue a regra de acessibilidade do console (a cor nunca é o único indicador de estado). O texto "Gravando" também serve ao vídeo: quem assiste sabe que aquilo é uma gravação.

**Alternativas consideradas:**
- Só o ponto vermelho pulsando — rejeitado: depende só da cor e não diz nada para quem não enxerga vermelho.
- Texto "REC" em caixa alta — rejeitado: a skill `frontend-design` desaconselha rótulos em caixa alta como padrão; "Gravando" em caixa normal diz o mesmo.

### 8. Acessibilidade aplicada desde o desenho

**Decisão:** alvos de toque de no mínimo 44×44 px (botão de gravação, botões de sugestão); foco visível com `focus-visible:outline-2` em todos os controles novos; rótulos em todos os controles (botão de gravação com rótulo visível, painel de demonstração com rótulo de seção); `prefers-reduced-motion` respeitado (o ponto do indicador não pulsa sob movimento reduzido — fica estático); o modo de gravação não muda o comportamento do leitor de tela além de remover os elementos ocultos do DOM.

**Racional:** segue as regras de prioridade 1 e 2 da `ui-ux-pro-max` e as regras de acessibilidade da `web-design-guidelines`, aplicadas no desenho como na `jarvis-interface`.

**Alternativas consideradas:**
- Deixar a acessibilidade para uma revisão posterior — rejeitado: refazer a interface depois custa mais que aplicar desde o desenho.

### 9. Testes com mocks, sem navegador real

**Decisão:** `lib/fullscreen.ts` — testes com `document` falso (API presente, API ausente, falha na chamada). `lib/demo-script.ts` — teste da lista fixa (5 falas, não vazias, em português). `RecordingToggle` — testes de rótulo e `aria-pressed` por estado, com `onToggle` falso. `DemoScript` — testes de clique em sugestão (chama `onSelect` com o texto) e de botões desativados quando ocupado. `ChatConversation` — testes de que o painel só aparece em modo de gravação e de que a sugestão envia a mensagem. `page.test.tsx` — testes de que em modo de gravação a faixa de status, o rodapé e o botão de tela cheia somem, o indicador "Gravando" aparece, o console ganha o enquadramento 9:16 e a ativação chama `enterFullscreen`.

**Racional:** segue o padrão de testes já usado nas changes anteriores e mantém a suíte executável nesta VM. A verificação do modo de gravação num navegador real e no celular fica para o Wesley (tarefa 2.1).

## Risks / Trade-offs

- **O modo de gravação só pode ser validado num navegador real e no celular** → Mitigação: a lógica de estado e de enquadramento é testada com mocks; a tarefa 2.1 no navegador real (e no celular, em vertical) é o critério de aceitação; sem ela, a change não é arquivada.
- **Tela cheia pode falhar sem gesto do usuário** → Mitigação: a falha é silenciada e o modo de gravação continua; a gravação não depende da tela cheia.
- **O enquadramento 9:16 depende de `100dvh`** → Mitigação: `dvh` já é usado no console (`h-dvh`); em navegadores sem suporte, o `max-w` com `calc` é ignorado e o console fica com a largura normal — a gravação continua possível, sem o enquadramento.
- **As falas fixas podem envelhecer** (a assistente muda, o modelo de voz muda) → Mitigação: a lista vive num módulo próprio (`lib/demo-script.ts`), de um lugar só, fácil de revisar; o roteiro é conteúdo do produto, não dado.
- **Sair da tela cheia pelo Esc não sai do modo de gravação** → Mitigação: decisão deliberada e documentada (decisão 4); o botão "Parar gravação" é o único caminho de saída.

## Migration Plan

Não há migração de dados. Rollback é reverter os dois commits desta change: o modo de gravação some e a interface volta ao console JARVIS atual, sem o botão de gravação e sem o painel de demonstração.

## Open Questions

- Nenhuma. O comportamento da conversa, dos endpoints e do provedor local foi verificado nas changes anteriores; a re-verificação do modo de gravação no navegador real e no celular é a tarefa 2.1.
