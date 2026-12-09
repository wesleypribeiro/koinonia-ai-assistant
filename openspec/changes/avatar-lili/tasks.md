# Tasks — avatar-lili

> **Aprovação de Wesley necessária antes de qualquer implementação** — diferente das changes anteriores, em que ele dispensou a aprovação. A proposta, o design e os deltas de spec foram escritos antes de qualquer código de implementação, como exige o SDD. Nenhuma tarefa de implementação (1, 2 ou 3) começa sem o "aprovado" dele, incluindo a escolha da ferramenta que gera o modelo (Avaturn ou Ready Player Me) e a confirmação de que o envio único de uma foto ao serviço de geração é aceitável. Nenhuma tarefa implementa o lip-sync por visemas (Rhubarb — evolução futura), a troca do modelo de voz RVC pela voz da Lili (trabalho futuro, treino) ou qualquer mudança nos endpoints.

## 0. Aprovação e geração do modelo (Wesley)

- [ ] 0.1 Aprovar a proposta (escolha da ferramenta: Avaturn primeiro, Ready Player Me como alternativa) e gerar o modelo `.glb`: usar o close-up `20261014_121744.jpg` como base (ou tirar uma selfie frontal neutra, com boa luz, se o resultado não convencer); ajustar cabelo cacheado e óculos na customização da ferramenta; baixar o `.glb` e colocá-lo em `apps/web/public/avatar/lili.glb`; verificar que o modelo exportado traz os blendshapes de boca e piscar (ex.: `jawOpen` e piscar — conferir na ferramenta ou num visualizador de GLB) e registrar o resultado aqui, sem inventar valores. Se nenhum gerador convencer, registrar e avaliar o plano B (foto animada por amplitude, opção E da proposta) antes de escrever código
- [ ] 0.2 Confirmar o envio único da foto ao serviço de geração escolhido e registrar a decisão aqui

## 1. Frontend — avatar 3D, lip-sync, fallback e renome

- [ ] 1.1 Instalar as dependências `three` e `@react-three/fiber` (linha compatível com React 19, a verificar na instalação); `@react-three/drei` só se a implementação precisar dos seus helpers. Antes de escrever código, ler o guia em `node_modules/next/dist/docs/` (regra do `apps/web/AGENTS.md`: esta versão do Next.js tem breaking changes). Registrar as versões instaladas aqui
- [ ] 1.2 Criar `apps/web/lib/avatar-motion.ts` com funções puras e testáveis: `levelToJawOpen(level, reducedMotion)` (RMS 0–1 → peso do blendshape `jawOpen`, com suavização e clamp) e as funções de movimento idle (respiração, piscar, cabeça); com `prefers-reduced-motion`, boca fechada e idle parado; e testes em `apps/web/lib/avatar-motion.test.ts` (nível 0 → boca fechada, nível 1 → boca aberta no máximo, valores fora do intervalo clampados, movimento reduzido → estático)
- [ ] 1.3 Criar `apps/web/components/LiliAvatar.tsx`: renderiza o `.glb` (URL de `NEXT_PUBLIC_AVATAR_MODEL_URL`, padrão `/avatar/lili.glb`) num `<Canvas>`, no mesmo lugar e tamanho da esfera (`h-60 w-60`, `sm:h-80 sm:w-80`); recebe `state` (`idle` | `listening` | `processing` | `speaking`) e `getLevel: () => number` (a mesma interface do `AudioOrb`); aplica respiração, piscar e cabeça por `requestAnimationFrame` sem re-render do React por quadro; enquanto `speaking`, o peso da boca segue o nível da reprodução; nos outros estados, a boca fica fechada; container com `role="img"` e `aria-label` do estado ("Avatar da Lili — ouvindo" etc.), canvas com `aria-hidden`; e testes em `apps/web/components/LiliAvatar.test.tsx` com `<Canvas>` e carregador de GLB falsos (fallback, `aria-label` por estado, movimento reduzido estático)
- [ ] 1.4 Atualizar `apps/web/components/ChatConversation.tsx`: renderizar o `LiliAvatar` no lugar da esfera, com fallback silencioso para o `AudioOrb` atual quando o modelo não existe, a URL falha ou o carregamento do GLB gera erro — sem exibir erro e sem afetar a conversa; manter os estados, a linha de estado e latência, o histórico rolável, a reprodução segmentada, a sincronização texto/áudio, o indicador de espera e o painel de demonstração; atualizar `apps/web/components/ChatConversation.test.tsx` (avatar renderizado quando o modelo carrega; esfera quando ele falha; testes existentes passando)
- [ ] 1.5 Renomear a persona na interface: `apps/web/app/layout.tsx` (`title: "Lili AI"`), `apps/web/app/page.tsx` (h1 "Lili AI") e revisão dos demais textos da interface que nomeiam a persona (as mensagens de erro e os rótulos são genéricos e não mudam); atualizar `apps/web/app/page.test.tsx`
- [ ] 1.6 Auditoria de acessibilidade e responsividade com as skills `ui-ux-pro-max` (`references/pro-rules.md`, checklist de entrega), `web-design-guidelines` (`references/command.md`) e `frontend-design`: contraste ≥ 4,5:1, alvos de toque ≥ 44×44 px, foco visível, rótulos em todos os controles, `prefers-reduced-motion` respeitado (avatar estático), sem rolagem horizontal em 360 px, estado da conversa anunciado por texto e não só pela animação; registrar o resultado da auditoria aqui
- [ ] 1.7 Medir e registrar aqui: tamanho do arquivo `.glb` usado, tempo de carregamento do modelo no navegador local e impacto no bundle do frontend (antes/depois do build), sem inventar valores
- [ ] 1.8 Atualizar o `README.md` com o avatar da Lili, o fornecimento local do modelo (geração externa, arquivo em `apps/web/public/avatar/lili.glb`, nunca versionado) e o renome para Lili AI; atualizar o `ARCHITECTURE.md` onde descreve a interface e o `openspec/project.md` com a nota de que a persona é "Lili AI" e o projeto continua "Koinonia AI Assistant"

## 2. Backend — saudação padrão da persona

- [ ] 2.1 Trocar o padrão do `SYSTEM_PROMPT` em `apps/api/app/config.py` para "Você é a Lili, uma assistente pessoal de inteligência artificial da Koinonia Dev. Responda em português brasileiro, de forma clara, amigável e direta." e o exemplo comentado em `apps/api/.env.example`; a personalidade continua configurável por `SYSTEM_PROMPT`, sem mudança de código de conversa; atualizar os testes de config se necessário. Nenhuma mudança de endpoint, cabeçalho ou `service`

## 3. Privacidade — modelo e fotos fora do versionamento

- [ ] 3.1 Adicionar ao `.gitignore` na raiz `*.glb`, `*.gltf`, `*.fbx` e `*.vrm` (modelos 3D do avatar, nunca versionar — mesmo padrão dos `*.pth`/`*.index`); verificar com `git status` que o arquivo `apps/web/public/avatar/lili.glb` (quando presente) não aparece como arquivo a versionar, e que nenhuma foto da Lili está na árvore do repositório

## 4. Verificação de ponta a ponta no navegador real (Wesley)

- [ ] 4.1 Após o `git pull`, com o modelo `.glb` em `apps/web/public/avatar/lili.glb`, subir backend e frontend e verificar num navegador real: o avatar da Lili aparece no centro do console no lugar da esfera e se move (respiração, piscar, cabeça); a boca se move junto com a fala nos fluxos de texto e de voz, trecho a trecho; o avatar fica estático com `prefers-reduced-motion`; sem regressão no console (histórico, faixa de status, latência, avisos), no modo de gravação do Reels (enquadramento 9:16 com o avatar no centro do quadro, painel de demonstração, Esc) e no celular em formato vertical; registrar o que foi observado, sem inventar valores

## 5. Documentação e verificação final

- [ ] 5.1 Executar a sequência completa de verificação (tipos, lint, format, testes de frontend e backend, build) e verificar que todos os comandos terminam com sucesso

## Workflow follow-up

- Arquivar a change após a verificação 4.1 no navegador real, movendo-a para `openspec/changes/archive/` e promovendo as especificações para `openspec/specs/` (nova spec `avatar-lili`; deltas em `interface-jarvis`, `conversacao` e `seguranca-configuracao`).
- Verificar o resultado arquivado antes de iniciar a próxima change.
