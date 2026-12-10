# Design — avatar-lili

## Context

Ver `proposal.md` — Why. Estado atual: `rvc-provider-colab` arquivada em 2026-12-09 (verificada no Colab real e no navegador, com o teste na interface confirmado por Wesley: "Testado. Tudo certo"); `reels-recording` implementada, aguardando verificação 2.1 em navegador real. A página inicial é o console JARVIS: título "Koinonia AI Assistant", faixa de status do provedor, esfera `AudioOrb` central reagindo ao áudio real, linha de estado e latência, histórico rolável, compositor, modo de gravação 9:16 com painel de demonstração. O `SYSTEM_PROMPT` padrão apresenta a assistente como "Koinonia, uma assistente pessoal de inteligência artificial da Koinonia Dev" (`apps/api/app/config.py`). As skills de design instaladas em `~/workspace/custom-skills/` (`ui-ux-pro-max`, `web-design-guidelines`, `frontend-design`) são lidas antes de desenhar, como nas changes de interface anteriores.

### Referência visual (fotos da Lili, 2026-12-09)

Três fotos compartilhadas por Wesley, em `workspace/user/media_library/image/`. Só o visível nas fotos é descrito aqui — nada além disso:

- `20261030_194445.jpg`: corpo inteiro, à noite, ao lado de uma decoração luminosa grande (bengala vermelha e branca); jaqueta acolchoada marrom, calça preta, botas pretas; cabelo escuro cacheado solto; óculos de armação escura; sorrindo.
- `20261014_121744.jpg`: retrato próximo, luz natural, cabelo escuro ondulado preso atrás, óculos de armação escura avermelhada, cardigã de tricô vinho estampado; sorrindo. **É a melhor referência para a geração**: rosto visível, enquadramento frontal, boa luz.
- `20260830_215110.jpg`: corpo inteiro, à noite sob luzes de rua, blusa verde escura, lenço bege, jeans, botas pretas, bolsa xadrez; cabelo escuro cacheado; óculos; sorrindo.

Traços comuns nas três fotos, relevantes para o avatar: **cabelo escuro cacheado/ondulado na altura dos ombros** e **óculos de armação escura**. As fotos mostram a Lili sorrindo; as ferramentas de geração pedem foto frontal, com boa luz e expressão neutra — o close-up é a melhor base disponível, mas pode ser preciso tirar uma selfie frontal neutra nova para a geração (tarefa 0.1). Óculos e cabelo cacheado são ajustados no passo de customização da ferramenta.

### Pesquisa de opções (2026-12-09)

Fontes consultadas por busca na web. Nenhuma fonte afirma semelhança perfeita a partir de fotos; a fidelidade só se confirma vendo o modelo gerado.

**Geração do modelo 3D a partir de foto:**

- **Avaturn** (avaturn.me): gera avatares humanos realistas a partir de uma selfie, com rig humanoide padrão e biblioteca de blendshapes ARKit (52 formas, incluindo visemas). Exporta `.glb`, `.fbx` e `.vrm`. Plano Basic gratuito para sempre (criação e exportação ilimitadas, sem cartão); o plano Pro (US$ 800/mês) é para API, marca própria e uso comercial — fora do escopo deste projeto, que só precisa gerar um avatar e baixar o `.glb`. Documentação de integração para web/HTML e Three.js. **Origem escolhida por Wesley em 2026-12-09.**
- **Meshy** (meshy.ai, Image to 3D): reconstrói um modelo 3D a partir de uma imagem, com topologia inteligente para web/tempo real, auto-rig e exportação `.glb`. Plano gratuito com 100 créditos/mês; uma geração custa cerca de 15–30 créditos, mas o download é limitado a modelos Meshy 6 Lite (10/mês), possivelmente sem textura — baixar o `.glb` texturizado provavelmente exige o Pro (US$ 20/mês). O modelo reproduz o que a foto mostra — costas e lados desconhecidos são inventados pela IA — e os blendshapes de boca do modelo exportado não são garantidos. **Descartada por Wesley em 2026-12-09** em favor do Avaturn: o Meshy é um gerador 3D genérico, sem blendshapes faciais garantidos, enquanto o Avaturn é feito para rostos a partir de selfie.

**Renderização no navegador:**

- **Three.js + `@react-three/fiber`**: o padrão para 3D no React. O `.glb` é carregado com `GLTFLoader` (via `@react-three/drei` ou direto) e renderizado num `<Canvas>`. Os blendshapes do modelo viram morph targets controláveis por quadro. **Atenção:** o projeto usa Next.js 16.5.1 e React 19.3.1, e o `apps/web/AGENTS.md` avisa que esta versão do Next.js tem breaking changes em relação ao conhecimento de treinamento — a implementação SHALL ler o guia em `node_modules/next/dist/docs/` antes de escrever código, e SHALL verificar a compatibilidade da linha v9 do `@react-three/fiber` com o React 19 na instalação.
- **Sem dependência de animação nova além dessa**: o movimento é procedural (respiração, piscar, boca por nível de áudio), aplicado por `requestAnimationFrame` escrevendo nos morph targets — o mesmo padrão da esfera, que escreve no `style` sem re-render do React por quadro.

**Lip-sync:**

- **Por amplitude (MVP)**: o nível RMS do áudio (0–1), já medido por `lib/audio-level.ts` e já usado pela esfera, vira o peso do blendshape `jawOpen`. Simples, em tempo real, sem dependência nova, funciona trecho a trecho com a reprodução segmentada que já existe. Limitação honesta: a boca abre e fecha com o volume, mas não forma os fonemas da fala — parece que está falando, sem precisão de visemas.
- **Por visemas com Rhubarb Lip Sync (evolução futura)**: o Rhubarb (open source) extrai fonemas do áudio e gera uma linha do tempo de visemas (formas A–H/X) com timestamps, que mapeiam para os blendshapes ARKit (`viseme_PP`, `viseme_aa`, `viseme_O` etc.). Existe port WebAssembly para o navegador (`lip-sync-engine`, npm), que roda a análise no cliente. A boca forma os fonemas de verdade, incluindo lábios fechados (M, B, P). Custos: análise por trecho antes ou durante a reprodução (dezenas a centenas de ms por trecho curto, a medir) e uma dependência WASM nova. **Risco aberto: o reconhecedor do Rhubarb foi feito para inglês; a precisão dos fonemas em pt-BR não está validada** — por isso fica fora do MVP, como evolução documentada.
- **Talking head 2D (LivePortrait e similares)**: anima a foto em 2D com o áudio. Rejeitado: precisa de modelo pesado em GPU num servidor (não roda no navegador), gera vídeo por trecho (latência), e o pedido do Wesley é explicitamente 3D.

## Goals / Non-Goals

**Goals:**

- A página inicial mostra a Lili como avatar 3D no centro do console, no lugar da esfera, em plano de busto, reagindo aos estados da conversa.
- A boca do avatar se move com o áudio reproduzido, trecho a trecho, nos fluxos de texto e de voz.
- O avatar respira, pisca e move levemente a cabeça quando visível; fica estático com `prefers-reduced-motion`.
- Sem o arquivo do modelo, a interface volta para a esfera atual, sem erro e sem quebrar a conversa.
- A persona exibida é "Lili AI" (título, saudação, textos); o projeto, os endpoints e o pipeline de voz não mudam.
- As fotos da Lili e o modelo `.glb` nunca entram no repositório público.
- Tudo o que já funciona continua funcionando, com os mesmos testes passando — e o modo de gravação do Reels continua enquadrando o console em 9:16, agora com o avatar no centro do quadro.

**Non-Goals:**

- Lip-sync preciso por visemas (Rhubarb) — evolução futura documentada, não entra no MVP.
- Troca do modelo de voz RVC pela voz da Lili — trabalho futuro (treino), fora desta change; a voz continua a do modelo configurado.
- Geração do avatar dentro do aplicativo (upload de foto, SDK do gerador) — a geração é um passo manual externo, feito por Wesley.
- Novo modo de gravação ou mudança no fluxo do Reels — o avatar só ocupa o lugar da esfera no modo existente.
- Streaming de áudio em tempo real (WebSocket ou SSE).
- Tema claro alternativo para o console.

## Decisions

### 1. Avatar 3D GLB gerado por ferramenta externa, servido localmente

**Decisão:** o modelo é um arquivo `.glb` gerado por Wesley no Avaturn (plano Basic gratuito), baixado e colocado em `apps/web/public/avatar/lili.glb`. O frontend carrega o modelo por URL configurável (`NEXT_PUBLIC_AVATAR_MODEL_URL`, padrão `/avatar/lili.glb`). O `.gitignore` na raiz ganha `*.glb`, `*.gltf`, `*.fbx` e `*.vrm`, no mesmo padrão dos `*.pth`/`*.index`.

**Racional:** gerar o avatar é um trabalho de ferramenta especializada (reconstrução facial, rig, blendshapes) que não cabe no repositório — o projeto só consome o arquivo final, como consome o `.pth`/`.index` do RVC. Servir o arquivo localmente mantém o aplicativo autocontido: depois da geração, nenhuma foto, modelo ou áudio sai do computador para exibir o avatar.

**Alternativas consideradas:**

- Gerar o avatar por SDK dentro do aplicativo (upload de foto no navegador) — rejeitado: exporia o fluxo de geração (e a foto) dentro do app e amarraria o projeto ao SDK de um fornecedor; a geração é um evento único, não um recurso do aplicativo.
- Hospedar o `.glb` na URL do gerador — rejeitado: dependeria do serviço externo toda vez que a página abre, e o avatar deixaria de funcionar sem internet ou se o link mudar.
- Modelar o avatar à mão (Blender) — rejeitado: exige habilidade de modelagem 3D que o projeto não tem; a geração por foto é o caminho pedido por Wesley.

### 2. Renderização com Three.js + react-three-fiber, no mesmo slot da esfera

**Decisão:** novo componente `LiliAvatar` em `apps/web/components/LiliAvatar.tsx`, que renderiza o `.glb` num `<Canvas>` do `@react-three/fiber` dentro da mesma área que a esfera ocupa hoje (`h-60 w-60`, `sm:h-[min(30rem,44dvh)] sm:w-[min(30rem,44dvh)]` — ver decisão 13), recebendo `state` (`idle` | `listening` | `processing` | `speaking`) e `getLevel: () => number` — a mesma interface que o `AudioOrb` recebe do `ChatConversation`. A animação é aplicada pelo loop `useFrame` do fiber (um `requestAnimationFrame` por quadro), escrevendo nos morph targets e na rotação da cabeça sem re-render do React por quadro. Dependências novas: `three@0.187.0` e `@react-three/fiber@9.8.2` (linha v9, compatível com React 19.3.1) + `@types/three@0.187.0` (devDependency); `@react-three/drei` NÃO foi necessário — o `GLTFLoader` do `three` basta, isolado em `apps/web/lib/avatar-loader.ts` para os testes. O enquadramento é por `Box3` (centraliza, apoia a base em y = 0, escala para altura ~1,7) com a câmera calculada da bounding box para o plano de busto (decisão 14); os controles de animação são descobertos na cena em `apps/web/lib/avatar-controls.ts`.

**Racional:** reutilizar o slot, os estados e a fonte de nível da esfera é o menor caminho que preserva tudo o que já foi verificado: o `ChatConversation` já orquestra microfone, reprodução segmentada e sincronização texto/áudio, e o avatar só consome os mesmos sinais. O padrão de animação fora do React é o mesmo da esfera, já testado.

**Alternativas consideradas:**

- Canvas 2D com a foto animada — rejeitado: não entrega o 3D pedido por Wesley.
- `<model-viewer>` (web component do Google) — rejeitado: renderiza o modelo, mas o controle fino dos morph targets por quadro e a integração com o estado da conversa são mais simples com o fiber, que já é o padrão React do projeto.
- Manter a esfera e colocar o avatar ao lado — rejeitado: dois centros visuais competem na tela e no quadro do Reels; o pedido é que a Lili _seja_ a cara do assistente, não um enfeite a mais.

### 3. Lip-sync por amplitude no MVP (boca segue o RMS)

**Decisão:** novo módulo `apps/web/lib/avatar-motion.ts` com funções puras: `levelToJawOpen(level, reducedMotion)` (RMS 0–1 → peso do blendshape `jawOpen`, com suavização) e as funções de movimento idle. Enquanto o estado é `speaking`, o peso da boca segue o nível da fonte de áudio ativa (a mesma `createElementLevelSource` da reprodução); nos outros estados, a boca fica fechada. **Degradação graciosa da boca** (implementada em `apps/web/lib/avatar-controls.ts`): usa o blendshape `jawOpen` (ou `JawOpen`/`mouthOpen`) se existir; senão, a rotação do osso da mandíbula se o rig tiver um (nó com "jaw" no nome); senão, sem morfologia de boca — o avatar continua respirando, piscando e movendo a cabeça, e o fallback para a esfera continua intacto. O modelo do Avaturn **do tipo T2** traz blendshapes ARKit (incluindo `jawOpen`), então o caminho principal é o esperado (decisão 10); a degradação existe para não assumir o formato de nenhum gerador específico. Os nomes de morph são comparados normalizados (minúsculas, sem `_`), então `jawOpen`, `JawOpen`, `jaw_open` e `mouthOpen` são equivalentes — o Avaturn não documenta uma grafia única.

**Racional:** o nível RMS já existe, já é medido em tempo real e já está ligado à reprodução por trecho — é o lip-sync mais simples que funciona com a arquitetura atual, sem análise de áudio nem dependência nova. A limitação (boca sem fonemas) é documentada na proposta e na spec, e o caminho de evolução (Rhubarb) está mapeado.

**Alternativas consideradas:**

- Visemas com Rhubarb WASM já no MVP — rejeitado: adiciona dependência, latência por trecho e a incógnita do pt-BR; o MVP precisa primeiro provar que o avatar renderiza e se move.
- Boca por análise de frequência (vogais por FFT) — rejeitado: mais complexo que o RMS sem chegar perto da precisão de visemas; o meio-termo não vale o custo.

### 4. Movimento idle procedural (respiração, piscar, cabeça)

**Decisão:** enquanto visível, o avatar respira (movimento sutil e lento do tronco/cabeça), pisca periodicamente (blendshape de piscar, intervalo aleatório em torno de alguns segundos) e move levemente a cabeça. O piscar continua enquanto fala; a respiração e o movimento de cabeça continuam em todos os estados. Nenhuma animação pré-gravada é exigida do modelo — o movimento é procedural, aplicado por código.

**Racional:** o idle procedural funciona com qualquer modelo rigado com os blendshapes padrão, sem depender de clipes de animação que o gerador pode ou não exportar. É o mínimo para o avatar parecer vivo sem falar.

**Alternativas consideradas:**

- Clipe de animação idle exportado pelo gerador — rejeitado: depende do que cada ferramenta exporta; se o modelo não trouxer o clipe, o avatar ficaria parado.
- Avatar totalmente estático fora da fala — rejeitado: um rosto parado no centro da tela parece quebrado, não "em espera".

### 5. Fallback para a esfera quando o modelo falta ou falha

**Decisão:** o `ChatConversation` renderiza o `LiliAvatar` quando o modelo está configurado e carrega; se o arquivo não existe, a URL falha ou o carregamento do GLB gera erro, renderiza o `AudioOrb` atual, com o mesmo comportamento de hoje (estados, nível, `aria-label`, `prefers-reduced-motion`). O fallback é silencioso: nenhum erro é exibido ao usuário e a conversa não é afetada. Em `jsdom` (testes), sem WebGL, o caminho do fallback é o que é exercitado.

**Racional:** o modelo é um arquivo local fornecido manualmente — um clone novo não tem o arquivo. A interface não pode quebrar por isso; a esfera é o comportamento verificado que já existe, e mantê-la como fallback preserva o aplicativo funcionando em qualquer máquina.

**Alternativas consideradas:**

- Erro visível pedindo o modelo — rejeitado: transformaria um arquivo opcional num bloqueio da conversa.
- Placeholder estático (foto ou silhueta) — rejeitado: a esfera já é o placeholder animado e verificado do projeto.

### 6. Renome da persona para Lili AI, sem tocar no projeto nem na API

**Decisão:** trocar o nome exibido da persona em: título da página (`apps/web/app/layout.tsx`, `title: "Lili AI"`), título do console (`apps/web/app/page.tsx`, h1 "Lili AI"), padrão do `SYSTEM_PROMPT` (`apps/api/app/config.py`: "Você é a Lili, uma assistente pessoal de inteligência artificial da Koinonia Dev. Responda em português brasileiro, de forma clara, amigável e direta.") e o exemplo comentado em `apps/api/.env.example`. Revisar os demais textos da interface que nomeiam a persona (hoje só o título e a saudação nomeiam; as mensagens de erro e os rótulos são genéricos e não mudam). Documentação: README (seção da interface e do system prompt), ARCHITECTURE (onde descreve a interface) e `openspec/project.md` (nota de que a persona é "Lili AI" e o projeto continua "Koinonia AI Assistant").

**Não muda:** nome do repo e do projeto (`koinonia-ai-assistant`, título do README, `service` do `/health`); endpoints (`/chat`, `/transcribe`, `/synthesize`, `/health`); cabeçalhos `X-Koinonia-RVC*`; pipeline de voz (Edge TTS, provedores RVC, modelo configurado); `apps/api/scripts/benchmark_texts.json` — os textos de benchmark são fixture de medição de tempo, e trocar o texto de saudação ("Olá, eu sou a Koinonia, sua assistente pessoal.") quebraria a comparabilidade com os benchmarks já medidos (local e Colab); os "Koinonia Dev" nos demais textos são a empresa, não a persona.

**Racional:** a persona é apresentação; o projeto é o repositório e o serviço. Separar os dois evita renomear o que é contrato (endpoints, cabeçalhos, `service`) e o que é medição (benchmarks), e deixa claro que a voz da Lili (modelo RVC) é outro trabalho.

**Alternativas consideradas:**

- Renomear o repo e o projeto para "lili-ai" — rejeitado: o projeto é da Koinonia Dev e o Reels é sobre ela; o pedido do Wesley é renomear a assistente, não o projeto.
- Trocar os textos de benchmark junto — rejeitado: quebraria a comparabilidade das medições já registradas (ver decisão 6).
- Manter "Koinonia" na saudação do system prompt — rejeitado: a assistente se apresentaria com o nome errado.

### 7. Privacidade por desenho: fotos e modelo fora do repositório

**Decisão:** as fotos da Lili nunca entram na árvore do repositório (nem em `public/`, nem em `assets/`, nem como fixture de teste). O modelo `.glb` vive em `apps/web/public/avatar/lili.glb`, servido pelo Next.js, com o `.gitignore` na raiz ganhando `*.glb`, `*.gltf`, `*.fbx` e `*.vrm` — o mesmo padrão dos `*.pth` e `*.index`. O caminho do modelo é configurável por `NEXT_PUBLIC_AVATAR_MODEL_URL` (padrão `/avatar/lili.glb`); a variável é só um caminho, não um segredo. A geração do avatar envia uma foto ao serviço escolhido **uma única vez**, fora do aplicativo — a proposta registra isso e a aprovação do Wesley cobre esse envio.

**Racional:** o `.gitignore` é a barreira que impede o acidente — um `git add .` não pode levar o modelo nem as fotos. O padrão já existe no projeto para os modelos de voz; estendê-lo ao avatar mantém uma única regra: nada que identifique a Lili é versionado.

**Alternativas consideradas:**

- Guardar o modelo fora de `public/` e servir pelo backend — rejeitado: o backend não serve arquivos estáticos e o avatar é um asset do frontend; servir pelo backend criaria um endpoint novo sem necessidade.
- Versionar o modelo com Git LFS — rejeitado: o repositório é público; LFS não resolve a privacidade, só o tamanho.

### 8. Acessibilidade no mesmo padrão da esfera

**Decisão:** o container do avatar tem `role="img"` e `aria-label` do estado ("Avatar da Lili — ouvindo" etc.), como a esfera; o `<canvas>` é `aria-hidden` e não recebe foco; o estado continua sendo anunciado pela linha de texto (`role="status"`, "Ouvindo… / Processando… / Falando…"), nunca só pela animação ou pela cor. Com `prefers-reduced-motion`, o avatar renderiza estático (pose neutra, boca fechada, sem idle e sem lip-sync) e a conversa funciona igual. Os alvos de toque, o foco visível e o contraste do console não mudam — o avatar não é um controle.

**Racional:** segue as decisões 7 e a auditoria da `jarvis-interface`; o avatar é apresentação, e a informação de estado já existe em texto.

**Alternativas consideradas:**

- Anunciar o estado da boca por `aria-live` — rejeitado: a boca muda a cada quadro; anunciar isso seria ruído para o leitor de tela.

### 9. Testes com mocks, sem WebGL nem navegador real

**Decisão:** `lib/avatar-motion.ts` — testes das funções puras (nível 0 → boca fechada, nível 1 → boca aberta no máximo, valores fora do intervalo clampados, movimento reduzido → boca fechada e idle parado). `LiliAvatar` — testes com o `<Canvas>` e o carregador de GLB falsos: fallback para a esfera quando o modelo falha, `aria-label` por estado, `prefers-reduced-motion` estático. `ChatConversation` — os testes existentes continuam passando (a esfera é o fallback exercitado em `jsdom`); testes novos verificam que o avatar é renderizado quando o modelo carrega e que a esfera aparece quando ele falha. A renderização real do modelo, o lip-sync com áudio de verdade e o movimento idle ficam para o navegador real (tarefa 4.1, feita por Wesley).

**Racional:** segue o padrão de testes das changes anteriores e mantém a suíte executável nesta VM. `jsdom` não tem WebGL — testar a renderização real aqui seria fingir.

### 10. O modelo do Avaturn precisa ser do tipo T2 (animável, com blendshapes ARKit)

**Decisão:** o `.glb` usado pelo projeto precisa ser o avatar do tipo **T2** do Avaturn — o tipo animável, com olhos e boca separados e blendshapes ARKit (incluindo `jawOpen` e os de piscar). O tipo **T1** tem o rosto estático, sem morph targets e sem osso da mandíbula, e não serve: na verificação 4.1, o primeiro `.glb` gerado era T1 (a inspeção retornou `MORPHS: []` e nenhum nó com "jaw"), e o avatar ficou parado — sem boca e sem piscar — mesmo com o áudio tocando. A tarefa 0.1 passa a exigir a escolha do T2 na geração, com a verificação dos morph targets no `.glb` exportado antes do teste no navegador. O componente registra no console o controle de boca detectado ao carregar o modelo (`console.info("[LiliAvatar] controle de boca:", control.kind)`), para o próximo diagnóstico ser imediato.

**Racional:** o lip-sync por amplitude e o piscar dependem dos blendshapes do modelo; sem eles, não há o que animar — o código degrada com graça para "sem morfologia de boca", mas o resultado é um avatar parado, que é exatamente o defeito encontrado. Escolher o tipo certo na geração é mais barato que qualquer contorno em código. A correção do código que acompanhou o defeito (nomes de morph comparados normalizados e idle com amplitudes visíveis) não substitui o T2: ela só garante que o T2 seja aproveitado por inteiro e que o próximo diagnóstico seja rápido.

**Alternativas consideradas:**

- Animar a boca do T1 por outro meio (ex.: escalar a região da boca) — rejeitado: sem morph nem osso da mandíbula, qualquer deformação seria artificial e de baixa qualidade.
- Aceitar o T1 e abrir mão do lip-sync — rejeitado: a boca que acompanha a fala é o requisito central da change.

### 11. Enquadramento da cintura para cima (a pose em T fora do quadro)

**Decisão:** o avatar é enquadrado só do quadril para cima: a câmera mira o centro da região cintura–cabeça e a distância é calculada da bounding box do modelo já enquadrado (`computeWaistUpFraming`, em `apps/web/lib/avatar-controls.ts`) — a linha do quadril é a metade da altura do modelo (as articulações do quadril ficam perto da metade da altura num humanoide), a janela vertical vai dela até o topo da cabeça com margem 1,10, e a distância sai dessa meia-altura e do FOV 35 (`AVATAR_CAMERA_FOV`, o mesmo do `<Canvas>`). Para o modelo padrão (altura 1,7, base em y = 0): mira em y = 1,275 e distância ≈ 1,48. O container, os estados, o lip-sync, o idle, o fallback e a acessibilidade não mudam; os braços **não** são reposados por rotação de ossos.

**Superada pela decisão 14:** o Wesley achou o tamanho ainda ruim e pediu corte acima dos seios com mais zoom — a janela de enquadramento passa a ser o plano de busto (base 0,8×altura, mira 1,53, distância ~0,67) e a função vira `computeBustFraming`. O resto desta decisão (câmera calculada da bounding box, nada muda além do enquadramento) continua valendo.

**Racional:** a pose em T de braços abertos do modelo exportado parecia estranha no quadro de corpo inteiro — foi o pedido do Wesley depois que o T2 funcionou. O enquadramento resolve sem tocar no rig: a câmera mais próxima corta a envergadura, e o rosto fica maior e mais legível no mesmo slot da esfera.

**Limitação honesta:** como o container é quadrado, a meia-largura visível é igual à meia-altura — os braços ficam fora do quadro a partir do cotovelo, mas ombros e parte do braço continuam visíveis, como num retrato de meio corpo. Esconder os braços por completo exigiria um viewport mais estreito que alto (mudar o tamanho do container) ou reposar os braços no rig (mudar a pose do modelo) — os dois fora do pedido, que é só enquadramento. A verificação 4.1 confirma visualmente se o corte ficou bom.

**Alternativas consideradas:**

- Reposar os braços por rotação dos ossos dos ombros — rejeitado na época: o pedido era enquadramento, não mudar a pose do rig; rotacionar ossos fora do idle previsto pode conflitar com as animações do modelo. **Revertido pela decisão 12:** a verificação visual mostrou que o enquadramento sozinho não tirou os braços em T do quadro quadrado, e o Wesley pediu para baixar os braços.
- Estreitar o canvas dentro do container quadrado — rejeitado: deixaria faixas vazias nas laterais e mudaria o layout do console; o corte pela câmera já tira a pose estranha do quadro.
- Manter o corpo inteiro — rejeitado: é exatamente o que o Wesley pediu para mudar.

### 12. Braços baixados ao lado do corpo por rotação dos ombros

**Decisão:** ao carregar o modelo, os braços são baixados para o lado do corpo por rotação dos ombros calculada a partir da direção real do braço no espaço do mundo (`poseArmsDown`, em `apps/web/lib/avatar-controls.ts`): para cada lado, a direção ombro→cotovelo (`LeftShoulder`→`LeftForeArm`, `RightShoulder`→`RightForeArm`) é levada até a desejada — para baixo e levemente para fora, `(±0,25, −1, 0)` normalizada (~77° a partir da horizontal) — com o quatérnio de `setFromUnitVectors`, aplicado ao ombro no espaço do pai do osso (`P⁻¹ · Q · P`). A pose é aplicada uma única vez, antes do enquadramento, e é absoluta (não incremental), então reaplicar não acumula; modelos sem os ombros ou sem os cotovelos passam sem alteração (com um aviso no console). A função retorna um relatório por braço e o componente registra no console `[LiliAvatar] braços:` (aplicado? + direções antes/depois). O plano de busto (decisão 14), a boca, o idle, o fallback e a acessibilidade não mudam.

**Racional:** o enquadramento sozinho não tirou os braços em T do quadro quadrado — na verificação visual (18:29 -03), os braços abertos continuavam visíveis e a pose parecia estranha. A primeira tentativa de baixar os braços (`7dee2d0`, `rotation.z` com sinais opostos) não funcionou no navegador real (print 18:50 -03): os braços continuaram exatamente em T, porque o eixo Z local do ombro no rig do Avaturn é o eixo de torção do braço, não o de balanço — girar nele só torce o braço no próprio eixo, invisível de frente. Girar pela direção real do braço no espaço resolve na origem, sem assumir nada sobre os eixos locais do rig e sem mudar o tamanho do container nem o enquadramento; os braços ao lado do corpo aparecem no quadro como num retrato de meio corpo.

**Risco honesto:** a pose depende dos nós `LeftForeArm`/`RightForeArm` existirem no modelo (a origem deles é a articulação do cotovelo) — se um rig futuro não os trouxer, o braço fica sem pose e o console registra o aviso; a verificação visual no navegador real continua sendo o critério, e a linha `[LiliAvatar] braços:` no console diz se a pose foi encontrada e aplicada. O ângulo de ~77° sai da direção desejada (`±0,25, −1, 0`), não de uma constante de rotação.

**Alternativas consideradas:**

- Rotação em torno do eixo Z local (`rotation.z`, tentativa `7dee2d0`) — já tentado e descartado: no rig do Avaturn o Z local é o eixo de torção, então os braços ficaram em T no navegador real.
- Enquadramento sozinho — já tentado (decisão 11) e insuficiente: os braços em T continuam no quadro quadrado.
- Estreitar o container para um retrato vertical — rejeitado: mudaria o layout do console e o slot da esfera; o pedido é tirar a pose estranha, não mudar o tamanho do quadro.
- Gerar o modelo já com os braços baixos no Avaturn — rejeitado: o Hub não oferece escolha de pose na exportação; a pose em T é a do modelo exportado.

### 13. Avatar maior na tela (container maior + câmera mais próxima)

**Decisão:** o avatar fica bem maior no console, com duas alavancas combinadas. (1) **Container maior no desktop:** `h-60 w-60` no celular (240 px, inalterado) e `sm:h-[min(30rem,44dvh)] sm:w-[min(30rem,44dvh)]` a partir de `sm:` — teto de 480 px e teto relativo de 44% da altura da viewport; em 1080p o container fica com ~475 px. O mesmo tamanho foi aplicado à esfera (`AudioOrb`), que é o fallback no mesmo slot — senão o layout encolheria quando o modelo falhasse. (2) **Câmera mais próxima:** `FRAME_MARGIN` 1,15 → 1,10 em `computeWaistUpFraming` (distância 1,55 → ~1,48 para o modelo padrão); a cintura–cabeça passa a preencher ~91% da altura do quadro, contra ~87% antes. A posição padrão da câmera no `<Canvas>` foi atualizada para os mesmos valores (mira 1,275, distância 1,48). O enquadramento continua cintura-para-cima (não vira close de rosto); braços baixos, lip-sync, idle, fallback, `prefers-reduced-motion` e acessibilidade não mudam.

**Racional:** com os braços baixos funcionando, o avatar preenchia ~90% do container — mas o container era só 320 px numa tela de 1920 px e o console ficava vazio, que foi o pedido do Wesley. O ganho vem das duas alavancas multiplicadas: container 320 → ~475 px (×1,48) e preenchimento 87% → 91% (×1,05), ou seja, ~1,55x maior na tela (~278 px de altura de avatar para ~432 px em 1080p). O teto em `44dvh` é o que permite crescer sem quebrar o modo Reels: no console 9:16 a largura útil é `56,25dvh − 64 px` de padding, e 44dvh cabe nela com folga em qualquer altura de viewport a partir de ~600 px; no celular o tamanho continua 240 px, que cabe numa viewport de 360 px. A margem 1,10 é o piso seguro para a respiração: o idle desloca o modelo ±0,03 na vertical e a meia-janela é 0,425, então a margem mínima para a cabeça não cortar no pico da respiração é 1,07 — com 1,10 sobra ~0,01 de folga no topo.

**Alternativas consideradas:**

- Só aumentar o container, sem apertar a câmera — rejeitado: o avatar continuaria com ~13% de espaço vazio no quadro; o zoom da câmera é barato e soma ao ganho.
- Só apertar a câmera (margem menor que 1,10) — rejeitado: abaixo de 1,07 a cabeça corta no pico da respiração do idle; 1,10 é o aperto máximo sem cortar.
- Container fixo de 480 px sem o teto em `dvh` — rejeitado: em telas baixas (ex.: 800 px de altura) o console 9:16 do modo Reels tem só ~386 px de largura útil e o avatar estouraria; o teto relativo ao console é o que mantém o modo de gravação sem regressão.

**Nota:** a parte de enquadramento desta decisão (cintura-para-cima, margem 1,10) foi superada pela decisão 14 — o container maior continua valendo.

### 14. Plano de busto com mais zoom (corte acima dos seios)

**Decisão:** o enquadramento deixa de ser cintura-para-cima (decisão 11) e passa a ser um plano de busto: `computeWaistUpFraming` vira `computeBustFraming` em `apps/web/lib/avatar-controls.ts` (tipo `WaistUpFraming` → `BustFraming`; todos os usos e testes atualizados) — a base da janela passa do quadril (0,5×altura) para o alto do peito (`BUST_FRACTION = 0,8`, base ≈ 1,36 no modelo padrão de 1,7 m, logo acima da linha dos seios ~1,275), o topo continua no alto da cabeça e a mira passa a ser o centro da nova janela (1,53). A margem foi recalculada para a janela estreita (meia-janela 0,17): `FRAME_MARGIN` 1,10 → 1,25, com distância ~0,67. Os ombros são cortados nas laterais do quadro — esperado num plano de busto. A posição padrão da câmera no `<Canvas>` foi atualizada para os mesmos valores (mira 1,53, distância 0,67). Container (`min(30rem,44dvh)` no desktop, 240 px no celular), braços baixos, lip-sync, idle, fallback, `prefers-reduced-motion`, acessibilidade e o encaixe no modo Reels 9:16 não mudam (o container não muda; só a câmera aperta).

**Racional:** com o avatar maior (decisão 13), o Wesley achou o tamanho ainda ruim e pediu explicitamente corte acima dos seios com mais zoom. A janela peito–cabeça (0,34 de altura) é menos da metade da cintura–cabeça (0,85), então a cabeça passa a ocupar ~54% da altura do quadro (antes ~25%) — o rosto fica bem maior e mais legível no mesmo slot. A margem 1,25 é o meio do intervalo seguro para a janela estreita: o piso 1,18 — (0,17 + 0,03) / 0,17 — é o mínimo para a cabeça não cortar no pico da respiração do idle (topo 1,73), e o teto ~1,32 é o máximo para o corte continuar acima da linha dos seios (~1,275) no pico; com 1,25 sobra ~0,01 de folga nas duas pontas. O container não muda porque o zoom da câmera já dá o ganho — e o teto em `44dvh` da decisão 13 continua garantindo o modo Reels.

**Alternativas consideradas:**

- Manter a cintura-para-cima e só aumentar o container — rejeitado: o container já está no teto que o modo Reels permite (`44dvh`); mais zoom só vem da câmera.
- Corte no pescoço (só rosto) — rejeitado: o pedido é acima dos seios, não um close de rosto; ombros e parte do peito no quadro mantêm o retrato natural.
- Margem menor que 1,18 — rejeitado: abaixo do piso a cabeça corta no pico da respiração do idle.

**Nota:** o enquadramento desta decisão (plano de busto com os ombros cortados) foi superado pela decisão 15 — o Wesley achou o corte apertado demais (ela ficou sem ombros no print de 2026-12-10) e a distância passa a considerar também a largura dos ombros. O resto (janela peito–cabeça, mira 1,53, margem 1,25) continua valendo.

### 15. Enquadramento cabeça-e-ombros + sorriso base

**Decisão:** duas mudanças no avatar, pedidas por Wesley em 2026-12-10 com print: (1) **o enquadramento passa a considerar a largura dos ombros** — a distância da câmera é o máximo entre a da janela vertical (peito–cabeça) e a da largura dos ombros, com a mesma margem (1,25); (2) **um sorriso suave e constante como expressão de repouso** — o blendshape `mouthSmile` com peso 0,35, aplicado uma única vez ao carregar o modelo.

**(1) Cabeça-e-ombros.** O quadro é quadrado, então a meia-largura visível é igual à meia-altura visível: para os ombros caberem na horizontal, a distância precisa cobrir a meia-largura dos ombros vezes a margem. A largura externa dos ombros é a estimativa antropométrica de ~0,26×altura (`SHOULDER_WIDTH_FRACTION`, 0,44 no modelo padrão) — NÃO a distância entre as origens dos ossos `LeftShoulder`/`RightShoulder`: no rig do Avaturn as origens ficam juntas, perto da clavícula (~0,2–0,26), e subestimam a largura externa. Medir pelos ossos foi a primeira versão desta decisão (correção `6a318df`) e falhou no navegador real: o código rodou (o `git log` mostrava `6a318df` e o console, os braços aplicados e o sorriso 0.35), mas a meia-largura resultante (~0,17 com a folga do deltóide) nunca superava a da janela vertical, então a distância ficava sempre na vertical (0,67) e o enquadramento não mudava — o "0,88" daquela correção era valor de cenário de teste, não do modelo real. Com a referência antropométrica, a distância vai para ~0,88 (mira continua 1,53), a cabeça ocupa ~41% do quadro e o fundo desce para ~1,25, perto da linha dos seios (1,275) — a cabeça continua inteira no quadro com folga para a respiração do idle (topo 1,73 contra o teto visível ~1,81). A posição padrão da câmera no `<Canvas>` foi atualizada para os mesmos valores (mira 1,53, distância 0,88) e o componente registra `console.info("[LiliAvatar] enquadramento:", { distância, larguraOmbros, miraY })` com 2 casas decimais, para o próximo teste mostrar os números. NÃO se usa `box.size.x`: a caixa inclui os braços em pose T (o `Box3.setFromObject` não considera a pose dos ossos) e é larga demais para os ombros. Container, braços baixos, lip-sync, idle, fallback, `prefers-reduced-motion`, acessibilidade e o encaixe no modo Reels 9:16 não mudam (o container não muda; só a câmera afasta).

**Compromisso honesto:** ombros visíveis e corte acima dos seios não cabem juntos num quadro quadrado — a janela vertical peito–cabeça tem 0,34 de altura e a largura dos ombros pede uma janela de ~0,55, então o fundo do quadro desce do alto do peito (1,36) para perto da linha dos seios (~1,25 no modelo padrão), e o topo dos seios pode tocar a borda inferior do quadro. É o preço de mostrar os ombros inteiros sem mudar o tamanho do container — e o Wesley já sabe: o pedido dele foi "cabeça-e-ombros", não "corte acima dos seios a qualquer custo".

**(2) Sorriso base.** `applyBaseSmile` escreve o peso `BASE_SMILE_WEIGHT = 0,35` no blendshape `mouthSmile` (com `mouthSmileLeft/Right` como alternativa), uma única vez ao carregar o modelo, no mesmo efeito que descobre o controle de boca; o sorriso cai no mesh do controle de boca (`findMouthControl`, quando é blendshape) — o rosto visível — e só usa a busca na cena inteira como fallback. O componente registra `console.info("[LiliAvatar] sorriso base:", peso)` — 0 quando o modelo não traz o morph (degradação graciosa). No ARKit, 1,0 é um sorrisão de boca aberta; 0,35 é um sorriso gentil de boca fechada — o suficiente para tirar a expressão séria sem parecer uma risada constante. O sorriso não briga com a boca nem com o piscar: cada animação escreve só no seu índice de morph. Se ficar forte ou fraco demais no navegador real, o ajuste é só o valor da constante.

**Racional:** no print de 2026-12-10, o plano de busto cortava os ombros e ela aparecia só como cabeça e pescoço sobre a blusa — estranho para um retrato — e a expressão neutra do modelo parecia triste/séria. A referência antropométrica (0,26×altura) estima a largura externa dos ombros sem depender do rig: as origens dos ossos não representam a largura externa, e o sorriso base resolve a expressão sem animação nova: é um peso estático, sem custo por quadro e sem conflito com o lip-sync. O log do enquadramento existe porque a primeira versão desta decisão falhou de forma silenciosa no navegador — com os números no console, o próximo teste mostra de imediato se a câmera afastou.

**Alternativas consideradas:**

- Medir a largura dos ombros pelas origens dos ossos (`measureShoulderWidth`) — tentado na correção `6a318df` e rejeitado após a verificação: as origens ficam juntas perto da clavícula e subestimam a largura externa, então a câmera nunca afastava e o enquadramento não mudava no navegador real. A função foi removida.
- Estimar a largura dos ombros por `box.size.x` — rejeitado: a caixa inclui os braços em T e é larga demais (~1,7 de envergadura), o que afastaria a câmera até o avatar ficar pequeno de novo.
- Estreitar o container para um retrato vertical — rejeitado: mudaria o layout do console e o slot da esfera; o pedido é mostrar os ombros, não mudar o tamanho do quadro.
- Sorriso animado por código (variando com o estado) — rejeitado: o pedido é uma expressão de repouso constante; variar o sorriso com o estado seria outra feature, sem pedido.
- Sorriso mais forte (0,5–0,7) — rejeitado na época, adotado em parte pela decisão 16: o 0,35 não aparecia quase nada no navegador real, então o peso subiu para 0,55; acima de ~0,5 o sorriso ARKit pode começar a abrir a boca e mostrar os dentes, o que brigaria com o `jawOpen` do lip-sync — a verificação 4.1 confirma se 0,55 fica na boca fechada.

**Nota:** este enquadramento foi abandonado pela decisão 16 — o Wesley achou o sorriso fraco e os ombros, os braços e o peito estranhos no print do `c4b1961`; o enquadramento passa a ser um close-up na clavícula e o sorriso sobe para 0,55.

### 16. Close-up na clavícula + sorriso mais forte

**Decisão:** duas mudanças no avatar, pedidas por Wesley em 2026-12-10 com print do `c4b1961`: (1) **o enquadramento vira um close-up (cabeça + pescoço + linha dos ombros, corte na clavícula)** — a distância da câmera passa a vir SÓ da janela vertical, sem termo horizontal de largura dos ombros; (2) **o sorriso base fica mais forte** — o peso `BASE_SMILE_WEIGHT` sobe de 0,35 para 0,55.

**(1) Close-up.** No quadro quadrado, ombros totalmente visíveis obrigam uma janela vertical de ~0,55 cujo fundo (~1,25) sempre inclui a parte de cima do peito — e foi isso que o Wesley viu no print do `c4b1961`: ombros e braços estranhos e o peito parecendo muito grande. Não dá para ter os três ao mesmo tempo num quadro quadrado: ombros inteiros, sem peito e cabeça num tamanho razoável. A saída é o que o pedido original "corte acima dos seios" queria dizer: cortar na clavícula, com os ombros cortados nas laterais do quadro (normal num retrato) e o peito e os braços fora dele. `computeBustFraming` vira `computeHeadshotFraming` (tipo `BustFraming` → `HeadshotFraming`); `SHOULDER_WIDTH_FRACTION` é removida — a largura dos ombros não entra mais no cálculo; a base da janela sobe para `HEADSHOT_FRACTION = 0,84` (base ≈ 1,43 no modelo padrão), mira 1,56, distância ~0,54, janela visível [~1,39, ~1,73] e cabeça ocupando ~60–65% do quadro. O fundo do quadro (1,39) fica abaixo da linha dos ombros (~1,45) — a linha dos ombros continua visível perto da base, mesmo no vale da respiração (~1,42) — e bem acima da linha dos seios (~1,275). A margem continua 1,25: o piso para a janela estreita (meia-janela 0,136) é 1,22, e com 1,25 o teto visível fica em ~1,73, com ~0,004 de folga no pico da respiração (o topo da caixa inclui o cabelo, então a coroa real tem mais folga). A posição padrão da câmera no `<Canvas>` foi atualizada para os mesmos valores (mira 1,56, distância 0,54) e o log do enquadramento passa a ser `console.info("[LiliAvatar] enquadramento:", { distância, fundoJanela, miraY })` — a largura dos ombros não é mais calculada. NÃO se usa `box.size.x`: a caixa inclui os braços em pose T e é larga demais. Os braços continuam baixos (`poseArmsDown`), mesmo fora do quadro. Container, lip-sync, idle, fallback, `prefers-reduced-motion`, acessibilidade e o encaixe no modo Reels 9:16 não mudam (o container não muda; só a câmera aperta).

**(2) Sorriso mais forte.** O 0,35 não aparecia quase nada no navegador real — no print do `c4b1961` ela continua séria — então o peso sobe para 0,55, um sorriso visível de boca fechada. A ressalva da decisão 15 (acima de ~0,5 o sorriso ARKit pode começar a abrir a boca e mostrar os dentes) continua valendo como risco: a verificação 4.1 no navegador real é quem confirma se 0,55 fica na boca fechada; se abrir a boca ou virar careta, o peso volta para baixo. O resto não muda: `applyBaseSmile` escreve o peso uma única vez ao carregar o modelo, no mesh do controle de boca, com o log `[LiliAvatar] sorriso base:`.

**Racional:** o `c4b1961` resolveu o tamanho da cabeça e trouxe os ombros para o quadro, mas o preço foi mostrar o peito — e no quadro quadrado não há como mostrar os ombros inteiros sem mostrar o peito. O close-up troca "ombros inteiros" por "corte na clavícula", que era o pedido original do Wesley ("corte acima dos seios"), e o sorriso maior resolve a expressão séria que o 0,35 não resolveu. O enquadramento continua sendo só câmera (nada muda no container), então o modo Reels 9:16 não é afetado.

**Alternativas consideradas:**

- Voltar para cintura-para-cima — rejeitado: o Wesley já rejeitou esse enquadramento duas vezes (tamanho ruim, depois corte acima dos seios com mais zoom); voltar traria o peito e os braços de volta ao quadro.
- Manter cabeça-e-ombros e só afastar mais a câmera — rejeitado: afastar mais deixaria a cabeça pequena de novo e o fundo desceria ainda mais para o peito.
- Estreitar o container para um retrato vertical — rejeitado (de novo): mudaria o layout do console e o slot da esfera; o pedido é o corte, não o tamanho do quadro.
- Sorriso animado por código — rejeitado (de novo): o pedido é uma expressão de repouso constante.

**Nota:** o enquadramento e o sorriso desta decisão foram ajustados pela decisão 17 — o Wesley aprovou o close-up como base ("Ficou quase bom! Gostei desse enquadramento.") e pediu sorriso bem exagerado inclusive falando, um pedaço do ombro no quadro e menos balanço vertical; o fundo desce para ~1,36 e o sorriso sobe para 0,8.

### 17. Sorriso bem exagerado + pedaço do ombro + idle sem flutuação

**Decisão:** três ajustes no avatar, pedidos por Wesley em 2026-12-10 com print do `c4f66fe` — o close-up está aprovado como base ("Ficou quase bom! Gostei desse enquadramento."): (1) **o sorriso base fica bem exagerado** — o peso `BASE_SMILE_WEIGHT` sobe de 0,55 para 0,8, inclusive durante a fala; (2) **o fundo da janela desce um pouco** — `HEADSHOT_FRACTION` de 0,84 para 0,82, para entrar um pequeno pedaço do ombro no quadro; (3) **o idle fica mais contido na vertical** — a respiração volta de ±0,03 para ±0,01 e o pitch da cabeça de ±0,06 para ±0,03 rad.

**(1) Sorriso bem exagerado, inclusive falando.** O 0,55 ainda parecia pouco no print do `c4f66fe` — "não está sorrindo quase nada" — e o pedido é um sorriso bem exagerado, inclusive quando ela fala. O peso sobe para 0,8. Confirmado por leitura de código que o sorriso NÃO some ao falar: o `useFrame` em `LiliAvatar.tsx` só escreve nos índices de `jawOpen` (via `applyJaw`) e de piscar (via `applyBlink`), nunca no índice do `mouthSmile`, que é escrito uma única vez ao carregar o modelo — então, falando, a boca abre com o `jawOpen` e os cantos continuam levantados. A ressalva da decisão 15 agora é o comportamento esperado do pedido, não só um risco: acima de ~0,5 o sorriso ARKit pode começar a abrir a boca e mostrar os dentes — com 0,8 isso é provável; a verificação 4.1 no navegador real é quem confirma se fica bom (um sorrisão) ou estranho (careta ou boca aberta demais); se ficar estranho, o peso volta para baixo. O log `[LiliAvatar] sorriso base:` passa a mostrar `0.8`.

**(2) Um pedaço do ombro no quadro.** No `c4f66fe` o fundo ficava em ~1,39 e só aparecia a camiseta rosa — o ombro não se distinguia. Com `HEADSHOT_FRACTION = 0,82` (base ≈ 1,39 no modelo padrão), a janela visível fica [~1,36, ~1,74] (mira 1,55, distância ~0,61) e a linha dos ombros (~1,45) fica ~0,09 acima da base do quadro — um pequeno pedaço do ombro (e da parte de cima do braço) entra no quadro, mantendo o peito fora: o fundo (1,36) continua bem acima da linha dos seios (~1,275). A cabeça vai para ~55% do quadro — continua close-up. Atenção à conta: a fração é 0,82, e não 0,80 — o fundo visível é mira menos meia-altura com margem, não a base da janela; com 0,80 o fundo ficaria em ~1,32 (perto demais da linha dos seios) e a distância em ~0,67. A posição padrão da câmera no `<Canvas>` foi atualizada para os mesmos valores (mira 1,55, distância 0,61) e o log do enquadramento passa a mostrar `distância: 0.61`, `fundoJanela: 1.36`, `miraY: 1.55`.

**(3) Idle sem flutuação.** No close-up a janela visível tem só ~0,38 de altura: a respiração de ±0,03 é ~8% do quadro e o pitch de ±0,06 rad soma ao balanço vertical — daí a sensação de que ela está flutuando, para cima e para baixo. A respiração volta para ±0,01 (~2,6% do quadro — o valor original da tarefa 1.2, que era invisível em plano aberto mas é o certo no close-up) e o pitch para ±0,03 rad (o valor original); o yaw lateral continua ±0,12 rad, porque o movimento lateral não é o problema. O movimento continua perceptível como "viva" — respiração, piscar e cabeça — sem balanço vertical evidente. A margem 1,25 continua com folga: o piso para a janela estreita (meia-janela 0,153) com respiração ±0,01 é 1,07, e o teto visível (~1,74) cobre o pico da respiração (coroa a 1,71) com ~0,03 de folga.

**Racional:** os três pedidos são ajustes finos sobre o close-up aprovado, não uma mudança de enquadramento: o sorriso maior resolve a expressão que o 0,55 não resolveu, o fundo um pouco mais baixo resolve o ombro que não se distinguia sem trazer o peito de volta, e o idle contido resolve a flutuação que só aparece no close-up — em plano aberto, ±0,03 era sutil; no close-up, a mesma amplitude vira ~8% do quadro. Nada muda no container, então o modo Reels 9:16 não é afetado.

**Alternativas consideradas:**

- Sorriso animado por código (variando com o estado) — rejeitado (de novo): o pedido é uma expressão constante e exagerada, inclusive falando; variar o sorriso com o estado seria outra feature.
- Descer o fundo até a linha dos ombros inteira (~1,25) — rejeitado: é o enquadramento cabeça-e-ombros da decisão 15, que traz o peito de volta ao quadro; o pedido é só um pedaço do ombro.
- Zerar o idle no close-up — rejeitado: o Wesley pediu menos balanço, não um avatar parado; o defeito original da 4.1 era justamente o avatar parado.

**Nota:** o sorriso, o idle e o olhar desta decisão foram ajustados pela decisão 18 — o Wesley achou que ela ainda flutua demais, que devia sorrir mais, que a boca devia abrir bem mais ao falar e que ela devia olhar para a frente, para o usuário; a respiração vai para ±0,005, o pitch para ±0,01 rad, o yaw para ±0,03 rad, o sorriso para 1,0 e o ganho do `jawOpen` para 2.

### 18. Idle quase parado + sorriso máximo + boca bem aberta + olhar para a frente

**Decisão:** quatro ajustes no avatar, pedidos por Wesley em 2026-12-10 (10:18 -03), com o `b332da1` no ar: (1) **o idle fica quase parado na vertical** — a respiração vai de ±0,01 para ±0,005 e o pitch da cabeça de ±0,03 para ±0,01 rad; (2) **o sorriso vai para o máximo** — `BASE_SMILE_WEIGHT` de 0,8 para 1,0; (3) **a boca abre bem mais ao falar** — o ganho do lip-sync (`JAW_GAIN`) dobra de 1 para 2; (4) **ela olha para a frente, para o usuário** — o yaw da cabeça cai de ±0,12 para ±0,03 rad.

**(1) Idle quase parado.** O Wesley ainda achou que ela flutua demais — a respiração de ±0,01 já era só ~2,6% do quadro no close-up, mas o balanço vertical continua perceptível, e o pitch de ±0,03 rad soma a ele. A respiração vai para ±0,005 (~1,3% do quadro) e o pitch para ±0,01 rad (~0,6°) — quase parada na vertical, só um fio de movimento para não parecer estátua. O piscar continua normal (não é movimento vertical contínuo) e o `prefers-reduced-motion` continua zerando tudo.

**(2) Sorriso máximo.** Terceiro pedido seguido de mais sorriso — o 0,8 ainda pareceu pouco — então o peso vai para 1,0, o máximo do morph. A ressalva da decisão 15 agora é quase certeza: em 1,0 o sorriso ARKit abre a boca e mostra os dentes; é o comportamento esperado do pedido, e a verificação 4.1 no navegador real é quem confirma se fica um sorriso grande ou uma careta; se virar careta, o peso volta para baixo. O log `[LiliAvatar] sorriso base:` passa a mostrar `1`.

**(3) Boca bem aberta ao falar.** O lip-sync por amplitude mapeava o nível de áudio (RMS 0–1) direto para o `jawOpen` (ganho 1), mas o RMS real da fala fica em ~0,1–0,4 (seno em escala cheia ≈ 0,7) — na prática a boca mal abria. Com `JAW_GAIN = 2`, um nível alto (0,45) vira `jawOpen` 0,9 e a boca satura em 1 a partir de 0,5: falando alto, a boca abre bem mais. A suavização por quadro (`JAW_SMOOTHING = 0,35`, média móvel exponencial) não muda — a boca não pode ficar tremendo. O sorriso continua constante durante a fala (decisão 17): a boca abre com o `jawOpen` e os cantos continuam levantados.

**(4) Olhar para a frente.** O yaw de ±0,12 rad (~7°) fazia a cabeça passar boa parte do tempo olhando para os lados, e o pitch para baixo — não para quem está na frente da tela. Com yaw ±0,03 rad (~1,7°) e pitch ±0,01 rad, a cabeça fica voltada para a câmera/usuário quase o tempo todo, com só um fio de movimento lateral. A pose de repouso do modelo já é de frente para a câmera e nada mais desvia o olhar: o `useFrame` só escreve o yaw/pitch do idle na cabeça (ou no grupo, sem osso de cabeça) e os ossos dos olhos não são controlados — de frente, os olhos olham para a frente. Não precisa controlar os ossos dos olhos.

**Racional:** os quatro pedidos são o mesmo ajuste fino do close-up aprovado: no close-up, qualquer movimento vertical é magnificado (a janela tem só ~0,38 de altura), a expressão e a boca são o que o Wesley vê o tempo todo, e o olhar para os lados quebra a sensação de que ela fala com quem está na tela. Nada muda no enquadramento, no container ou no modo Reels 9:16.

**Alternativas consideradas:**

- Zerar o idle (respiração e cabeça em zero) — rejeitado: o Wesley pediu menos balanço, não um avatar parado; o defeito original da 4.1 era justamente o avatar parado.
- Controlar os ossos dos olhos para fixar o olhar — rejeitado: desnecessário; a cabeça de frente já faz os olhos olharem para a frente, e o rig pode nem expor os olhos como ossos separados.
- Ganho da boca maior que 2 (ex.: 3) — rejeitado: saturaria a boca totalmente aberta já em nível moderado (~0,33) e a variação de amplitude (a boca abrir mais nos picos) sumiria.
- Sorriso animado por código (variando com o estado) — rejeitado (de novo): o pedido é uma expressão constante e máxima, inclusive falando.

## Risks / Trade-offs

- **A semelhança do modelo gerado é incerta** → Mitigação: a aprovação escolhe a ferramenta (Avaturn primeiro, RPM como alternativa); a tarefa 0.1 prevê avaliar o modelo gerado antes de qualquer código e, se nenhum convencer, o plano B (opção E, foto animada) é registrado — a change não promete um rosto idêntico.
- **As fotos disponíveis podem não bastar para a geração** → Mitigação: a tarefa 0.1 prevê tirar uma selfie frontal neutra, com boa luz, se o close-up não gerar um resultado aceitável; óculos e cabelo cacheado são ajustados na customização da ferramenta.
- **O modelo pode não ter os blendshapes esperados (`jawOpen`, piscar)** → Mitigação: a tarefa 0.1 verifica os blendshapes do `.glb` exportado (na ferramenta ou num visualizador); se faltarem, a implementação registra e o fallback é a esfera — sem inventar boca. **Confirmado na verificação 4.1:** o primeiro `.glb` era do tipo T1 do Avaturn (rosto estático, `MORPHS: []`) — a geração precisa ser do tipo T2 (decisão 10); o componente agora registra o controle detectado no console.
- **A foto é enviada ao serviço de geração uma única vez** → Mitigação: registrado na proposta e na spec de segurança; a aprovação do Wesley cobre esse envio; depois da geração, nada mais sai do computador.
- **O lip-sync por amplitude não forma fonemas** → Mitigação: documentado como limitação do MVP; a evolução por visemas (Rhubarb) está mapeada, com o risco do pt-BR registrado.
- **Novas dependências 3D (`three`, `@react-three/fiber`)** → Mitigação: são as bibliotecas padrão para 3D em React; o tamanho do bundle e o tempo de carregamento do modelo são medidos na implementação e registrados (tarefa 1.8); o fallback garante que a página abre mesmo sem o modelo.
- **Next.js 16.5.1 com breaking changes** → Mitigação: a implementação SHALL ler o guia em `node_modules/next/dist/docs/` antes de escrever código (regra do `apps/web/AGENTS.md`) e verificar a compatibilidade do `@react-three/fiber` com o React 19.
- **O avatar só pode ser validado com o modelo real num navegador real** → Mitigação: as funções de movimento são puras e testadas; a tarefa 4.1 no navegador real é o critério de aceitação; sem ela, a change não é arquivada.
- **A pose dos braços depende dos nós do cotovelo no rig** → Mitigação: sem `LeftForeArm`/`RightForeArm` o braço fica sem pose (com aviso no console) e a conversa continua; a rotação é calculada pela direção real do braço no espaço, sem depender dos eixos locais do rig; a verificação 4.1 decide visualmente com a linha `[LiliAvatar] braços:` no console (ver decisão 12).

## Migration Plan

Não há migração de dados. Rollback é reverter os commits desta change: a interface volta à esfera e ao nome "Koinonia AI Assistant", e o `.glb` local (nunca versionado) simplesmente deixa de ser usado. O `SYSTEM_PROMPT` volta ao padrão anterior.

## Open Questions

- **Decisão registrada (Wesley, 2026-12-09): o modelo é gerado no Avaturn (plano Basic gratuito)** — a confirmação do envio único de uma foto ao serviço foi dada na aprovação. A geração do `.glb` em si ainda é pendente (tarefa 0.1) e bloqueia a verificação 4.1.
- **Evolução futura (não bloqueia o MVP): o lip-sync por visemas (Rhubarb) funciona bem em pt-BR?** A validar quando a evolução for proposta — o reconhecedor foi feito para inglês.
- Nenhuma outra. O comportamento da conversa, dos endpoints e dos provedores de voz foi verificado nas changes anteriores; a re-verificação do console, do histórico e do modo de gravação com o avatar é a tarefa 4.1.
