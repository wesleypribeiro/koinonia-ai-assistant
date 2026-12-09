# Proposal — avatar-lili

## Why

A conversa por voz e texto funciona de ponta a ponta, verificada no navegador real com o provedor Colab: transcrição, LLM, síntese com a voz RVC, reprodução segmentada com o texto sincronizado ao áudio e o modo de gravação do Reels. Mas a assistente ainda não tem um rosto: o elemento central da tela é a esfera ciano do console JARVIS — um símbolo genérico de "assistente de IA", que poderia ser qualquer assistente. E o nome exibido continua sendo o do projeto, "Koinonia AI Assistant", em vez do nome da assistente.

O Wesley pediu, em 2026-12-09, para colocar a esposa dele, a **Lili**, como a cara do assistente: um avatar 3D dela que se mova e mexa a boca quando fala, e o nome do assistente passa a ser **Lili AI**. O projeto e o repositório continuam `koinonia-ai-assistant` (é o projeto da Koinonia Dev); só a persona muda. A voz final também será a dela, a treinar — o modelo Eric Cartman é só exemplo, e a troca do modelo de voz é trabalho futuro, fora desta change.

O que falta, em ordem de impacto:

1. **Não há rosto.** A esfera não representa ninguém. Num vídeo, a assistente é um círculo brilhante; com o avatar, o Reels mostra uma pessoa falando — que é o ponto do projeto: uma assistente pessoal com rosto e voz próprios.
2. **A boca não se move.** A esfera pulsa com o volume, mas não há boca nem rosto. Para o avatar convencer falando, a boca precisa se mover junto com o áudio que está tocando, trecho a trecho, como o texto já faz.
3. **O nome exibido é o do projeto.** O título da página, a saudação do system prompt e os textos da interface ainda chamam a assistente de "Koinonia". A persona "Lili AI" precisa estar nesses pontos — e em nenhum outro lugar (o repo, os endpoints e os cabeçalhos da API não mudam).
4. **O avatar precisa ser privado por desenho.** As fotos da Lili e o arquivo do modelo 3D não podem ir para o repositório público, como já acontece com o `.pth`/`.index` do RVC. Se o fornecimento local não for definido na proposta, o arquivo acaba versionado por acidente.

## What Changes

- **Avatar 3D da Lili como centro visual (`LiliAvatar`)**: o avatar substitui a esfera JARVIS no centro do console — no mesmo lugar e no mesmo tamanho — e reage aos mesmos estados da conversa (`idle` | `listening` | `processing` | `speaking`) e ao mesmo nível de áudio que a esfera usa. O resto do console não muda: histórico, faixa de status do provedor, linha de estado e latência, compositor e modo de gravação continuam como estão.
- **Modelo 3D gerado a partir de foto, servido localmente**: o modelo é um arquivo `.glb` gerado por Wesley numa ferramenta externa (ver "Opções avaliadas"), baixado e colocado em `apps/web/public/avatar/lili.glb`, carregado por caminho configurável (`NEXT_PUBLIC_AVATAR_MODEL_URL`, padrão `/avatar/lili.glb`). O arquivo nunca é versionado (`.gitignore`), como o `.pth`/`.index`. Sem o arquivo, a interface volta para a esfera atual — sem erro e sem quebrar a conversa.
- **Lip-sync por amplitude no MVP**: a boca do avatar (blendshape `jawOpen`) abre e fecha seguindo o nível RMS do áudio reproduzido, medido pela fonte que já existe (`lib/audio-level.ts`) — a mesma que move a esfera. É a boca se movendo com a fala, trecho a trecho, sem análise de fonemas. A sincronização precisa por visemas (Rhubarb) fica como evolução futura documentada, não entra no MVP.
- **Movimento idle**: respiração sutil, piscar periódico e leve movimento de cabeça, sempre que o avatar está visível. Com `prefers-reduced-motion`, o avatar fica estático (pose neutra, boca fechada).
- **Renome da persona para Lili AI**: título da página (`layout.tsx`), título do console (`page.tsx`), saudação padrão do `SYSTEM_PROMPT` (`apps/api/app/config.py` e `apps/api/.env.example`) e os textos da interface que nomeiam a persona. O nome do repo/projeto, os endpoints, os cabeçalhos `X-Koinonia-RVC*` e o `service` do `/health` NÃO mudam. O `benchmark_texts.json` NÃO muda (é fixture de medição; ver design).
- **Referência visual**: as 3 fotos compartilhadas por Wesley em 2026-12-09 (ver design) — cabelo escuro cacheado na altura dos ombros, óculos de armação escura. A melhor referência é o close-up `20261014_121744.jpg`. A geração pode exigir uma selfie frontal neutra nova (ver "Riscos").
- **Testes automatizados com mocks para tudo que é novo** — nenhum teste SHALL exigir WebGL, microfone ou navegador real. A renderização real do avatar só é validada no navegador real (tarefa 4.1, feita por Wesley).
- **Documentação atualizada**: o `README.md` passa a descrever o avatar da Lili, o fornecimento local do modelo e o renome; o `ARCHITECTURE.md` é atualizado onde descreve a interface; o `openspec/project.md` ganha a nota de que a persona é "Lili AI" e o projeto continua "Koinonia AI Assistant".

## Opções avaliadas (resumo)

Pesquisa feita em 2026-12-09 (detalhes e fontes no `design.md`). Nenhuma ferramenta promete semelhança perfeita a partir de fotos — a fidelidade é incerta em todas e só se confirma vendo o modelo gerado.

| Opção | O que é | Fidelidade | Lip-sync | Custo | Privacidade |
|---|---|---|---|---|---|
| **A — GLB de Avaturn ou Ready Player Me + Three.js (RECOMENDADA)** | Foto → avatar 3D rigado com blendshapes ARKit, exportado como `.glb`; renderização com `three` + `@react-three/fiber` | A melhor entre as gratuitas (Avaturn mais realista; RPM mais estilizado) | Por amplitude no MVP; visemas depois (o GLB já traz os blendshapes) | Gratuito nos planos gratuitos; sem custo recorrente no MVP | A foto é enviada ao serviço uma única vez, na geração; depois tudo é local |
| B — GLB do Meshy (Image to 3D) + mesma renderização | Foto → malha 3D (GLB) com auto-rig | Aproximada; costas/lados são inventados; blendshapes de boca a validar | Igual à A | Créditos (gratuito: 100/mês; ~15–30 por geração) | Mesmo envio único da foto |
| C — Visemas com Rhubarb (WASM no navegador) | Análise de fonemas do áudio → linha do tempo de visemas | Boca forma os fonemas de verdade | Mais preciso, incluindo lábios fechados (M, B, P) | Gratuito (open source); custo de CPU por trecho | Local; mas o reconhecedor foi feito para inglês — pt-BR não validado |
| D — Talking head 2D (LivePortrait e similares) | Foto + áudio → vídeo 2D animado | Fotorrealista parado | Bom, mas em vídeo | Precisa de GPU em servidor; latência por trecho | Foto e áudio passam por servidor externo |
| E — Foto animada por amplitude (plano B leve) | Retrato 2D com boca/olhos animados pelo volume | Não é 3D | Só abre/fecha com o volume | Quase zero | Totalmente local |

**Recomendação:** opção A como MVP — gerar o modelo no **Avaturn** primeiro (mais realista) e, se o resultado não convencer, tentar o **Ready Player Me** — com renderização em `three` + `@react-three/fiber` e lip-sync por amplitude. A opção C (visemas) fica como evolução futura, fora do MVP. A opção D está rejeitada para este projeto (precisa de servidor com GPU e o pedido é explicitamente 3D). A opção E é o plano B se nenhuma geração 3D convencer.

## Capabilities

### New Capabilities

- `avatar-lili`: avatar 3D da Lili como centro visual da interface, com movimento idle, lip-sync por amplitude sincronizado com o áudio reproduzido, fallback para a esfera quando o modelo local falta, fornecimento local do modelo (nunca versionado) e renome da persona para Lili AI.

### Modified Capabilities

- `interface-jarvis`: o elemento central do console deixa de ser a esfera e passa a ser o avatar da Lili; a esfera vira o fallback quando o modelo local não está disponível; o título do console passa a ser "Lili AI". Layout, histórico, faixa de status, modo de gravação e acessibilidade não mudam.
- `conversacao`: o `SYSTEM_PROMPT` padrão passa a apresentar a assistente como Lili, da Koinonia Dev. A personalidade continua configurável por `SYSTEM_PROMPT`, sem mudança de código.
- `seguranca-configuracao`: a regra de não versionar passa a cobrir também os modelos 3D do avatar (`.glb`, `.gltf`, `.fbx`, `.vrm`) e as fotos da Lili, que nunca entram no repositório.

## Impact

- **Código alterado:** frontend — `apps/web/components/LiliAvatar.tsx` (novo, avatar 3D com Three.js), `apps/web/lib/avatar-motion.ts` (novo, mapeamento nível → boca e movimento idle, funções puras testáveis), `apps/web/components/ChatConversation.tsx` (avatar no lugar da esfera, com fallback), `apps/web/app/page.tsx` (título "Lili AI"), `apps/web/app/layout.tsx` (título da página "Lili AI"), `apps/web/app/globals.css` (se preciso, estilos do canvas e `prefers-reduced-motion`). Backend — `apps/api/app/config.py` (padrão do `SYSTEM_PROMPT`), `apps/api/.env.example` (exemplo comentado). Testes em `apps/web/components/LiliAvatar.test.tsx` (novo), `apps/web/lib/avatar-motion.test.ts` (novo), `ChatConversation.test.tsx`, `page.test.tsx` e testes de config do backend se necessário. `.gitignore` na raiz (modelos 3D do avatar).
- **Dependências novas:** `three` e `@react-three/fiber` (versão compatível com React 19, a verificar na instalação); `@react-three/drei` só se a implementação precisar dos seus helpers (carregador de GLB, por exemplo) — sem ela se não precisar. Nenhuma dependência nova no backend.
- **Sistemas afetados:** somente a interface da conversa e o texto padrão do `SYSTEM_PROMPT`. Nenhuma mudança de contrato com o backend (endpoints, cabeçalhos e `service` não mudam). O pipeline de voz não muda.
- **Pré-requisitos para a aplicação:** o arquivo do modelo `.glb`, gerado por Wesley na ferramenta escolhida e colocado em `apps/web/public/avatar/lili.glb` (passo manual, tarefa 0.1). Sem ele, a interface usa a esfera — a implementação e os testes não dependem do arquivo existir.

## Nota sobre aprovação

**Esta proposta precisa da aprovação do Wesley antes de qualquer implementação** — diferente das changes anteriores, em que ele dispensou a aprovação. A decisão principal da aprovação é a escolha da abordagem do avatar: gerar o modelo no Avaturn primeiro (recomendado), no Ready Player Me, ou outra opção da tabela — e a confirmação de que o envio único de uma foto ao serviço de geração é aceitável. A proposta, o design, as tasks e os deltas de spec foram escritos antes de qualquer código, como exige o SDD. Nenhuma tarefa de implementação começa sem o "aprovado" dele.

## Impacto da não aprovação

Sem esta change, a assistente continua sendo a esfera ciano genérica com o nome do projeto, sem rosto e sem o nome Lili AI — e o Reels continua mostrando um círculo brilhante em vez da Lili falando. Nada do que já funciona é afetado: a conversa, a voz RVC e o modo de gravação continuam como estão.
