# Avatar Lili

## Purpose

Definir o avatar 3D da Lili como a cara do assistente: o centro visual da interface, com movimento idle e boca sincronizada com o áudio reproduzido, fornecido por arquivo local nunca versionado, com fallback para a esfera JARVIS — e a persona exibida "Lili AI", sem mudar o projeto, os endpoints ou o pipeline de voz.

## ADDED Requirements

### Requirement: Avatar 3D da Lili como centro visual

O sistema SHALL exibir o avatar 3D da Lili no centro do console, no lugar da esfera, no mesmo lugar e tamanho que a esfera ocupava (`h-60 w-60`, `sm:h-80 sm:w-80`), seguindo os mesmos estados da conversa (`idle` | `listening` | `processing` | `speaking`) e o mesmo nível de áudio medido em tempo real. O resto do console (histórico, faixa de status, linha de estado e latência, compositor, modo de gravação) SHALL NOT mudar por causa do avatar.

#### Scenario: Página abre com o avatar no centro

- **WHEN** a página inicial carrega com o modelo disponível
- **THEN** o avatar da Lili está no centro do console, no lugar da esfera, com o histórico e o compositor, sem rolagem horizontal em telas de 360 px de largura

#### Scenario: Avatar acompanha os estados da conversa

- **WHEN** a conversa passa de em espera para ouvindo, processando e falando
- **THEN** o avatar reflete cada estado, como a esfera fazia

#### Scenario: Avatar no modo de gravação

- **WHEN** o modo de gravação está ativo
- **THEN** o avatar continua no centro do console enquadrado em 9:16, com o painel de demonstração e o compositor funcionando

### Requirement: Boca sincronizada com o áudio reproduzido (lip-sync por amplitude)

O sistema SHALL mover a boca do avatar seguindo o nível RMS do áudio reproduzido (0–1), trecho a trecho: enquanto o estado é `speaking`, o peso do blendshape de boca (`jawOpen`) SHALL seguir o nível da fonte de áudio ativa; nos outros estados, a boca SHALL ficar fechada. A boca SHALL NOT ser animada por temporizador ou por valores inventados.

#### Scenario: Boca se move com a fala no fluxo de texto

- **WHEN** o usuário envia uma mensagem de texto e a resposta começa a tocar
- **THEN** a boca do avatar se abre e fecha seguindo o volume do áudio de cada trecho

#### Scenario: Boca se move com a fala no fluxo de voz

- **WHEN** o usuário grava um áudio e a resposta começa a tocar
- **THEN** a boca do avatar se abre e fecha seguindo o volume do áudio de cada trecho

#### Scenario: Boca fechada fora da fala

- **WHEN** a assistente não está falando (em espera, ouvindo ou processando)
- **THEN** a boca do avatar fica fechada

### Requirement: Movimento idle — respiração, piscar e cabeça

O sistema SHALL animar o avatar com movimento idle procedural enquanto ele está visível: respiração sutil, piscar periódico e leve movimento de cabeça. O piscar SHALL continuar enquanto a assistente fala. O movimento idle SHALL NOT depender de clipe de animação exportado com o modelo.

#### Scenario: Avatar parece vivo em espera

- **WHEN** a página está aberta sem conversa em andamento
- **THEN** o avatar respira, pisca e move levemente a cabeça

#### Scenario: Avatar pisca enquanto fala

- **WHEN** a assistente está falando a resposta
- **THEN** o avatar continua piscando enquanto a boca segue o áudio

### Requirement: Fallback para a esfera quando o modelo falta ou falha

O sistema SHALL exibir a esfera JARVIS atual, com o mesmo comportamento de hoje, quando o arquivo do modelo não existe, a URL configurada falha ou o carregamento do modelo gera erro. O fallback SHALL ser silencioso: nenhum erro SHALL ser exibido ao usuário e a conversa SHALL NOT ser afetada.

#### Scenario: Clone novo sem o modelo

- **WHEN** a página carrega num clone sem o arquivo do modelo
- **THEN** a esfera aparece no centro do console, no lugar do avatar, e a conversa funciona normalmente

#### Scenario: Falha ao carregar o modelo

- **WHEN** o carregamento do modelo falha
- **THEN** a esfera aparece no centro do console e a conversa continua funcionando

### Requirement: Modelo local, nunca versionado

O sistema SHALL carregar o modelo do avatar de um arquivo local (`.glb`), em caminho configurável por `NEXT_PUBLIC_AVATAR_MODEL_URL` (padrão `/avatar/lili.glb`, arquivo em `apps/web/public/avatar/lili.glb`). O repositório SHALL ignorar, por `.gitignore`, os modelos 3D do avatar (`.glb`, `.gltf`, `.fbx`, `.vrm`). As fotos da Lili SHALL NOT entrar na árvore do repositório em nenhum lugar.

#### Scenario: Modelo fornecido localmente

- **WHEN** o arquivo do modelo está em `apps/web/public/avatar/lili.glb`
- **THEN** o avatar é carregado dele, sem nenhuma requisição a serviço externo

#### Scenario: Modelo não é versionado

- **WHEN** o desenvolvedor roda `git status` com o arquivo do modelo na árvore do projeto
- **THEN** o Git ignora o arquivo e ele não aparece como arquivo a versionar

### Requirement: Movimento reduzido desativa a animação do avatar

Com `prefers-reduced-motion`, o avatar SHALL ficar estático (pose neutra, boca fechada, sem respiração, piscar, cabeça ou lip-sync). A conversa SHALL funcionar igual, e o estado SHALL continuar sendo informado pela linha de texto.

#### Scenario: Avatar estático com movimento reduzido

- **WHEN** o navegador está configurado com `prefers-reduced-motion`
- **THEN** o avatar não se move nem mexe a boca, e a conversa funciona normalmente

### Requirement: Acessibilidade do avatar

O container do avatar SHALL ter `role="img"` e `aria-label` do estado ("Avatar da Lili — ouvindo" etc.); o canvas SHALL ser `aria-hidden` e SHALL NOT receber foco. O estado da conversa SHALL continuar sendo anunciado pela linha de texto (`role="status"`), nunca só pela animação ou pela cor. O avatar SHALL NOT ser um controle: nenhum alvo de toque ou atalho de teclado novo é criado por ele.

#### Scenario: Estado do avatar sem depender só da animação

- **WHEN** a assistente está ouvindo, processando ou falando
- **THEN** o estado é informado por texto além da animação do avatar

#### Scenario: Avatar não captura o teclado

- **WHEN** o usuário navega pela interface só com o teclado
- **THEN** o avatar não recebe foco e todos os controles continuam alcançáveis

### Requirement: Persona exibida é Lili AI

O sistema SHALL apresentar a assistente como **Lili AI**: título da página "Lili AI", título do console "Lili AI" e saudação padrão do `SYSTEM_PROMPT` apresentando a assistente como Lili, da Koinonia Dev. O nome do repo e do projeto SHALL continuar `koinonia-ai-assistant`; os endpoints, os cabeçalhos `X-Koinonia-RVC*` e o `service` do `/health` SHALL NOT mudar; os textos de benchmark SHALL NOT mudar.

#### Scenario: Título e saudação com o nome Lili AI

- **WHEN** a página carrega e a assistente responde a uma apresentação
- **THEN** o título exibido é "Lili AI" e a assistente se apresenta como Lili

#### Scenario: Projeto e API mantêm o nome Koinonia

- **WHEN** o repositório, os endpoints ou o `/health` são consultados
- **THEN** o nome do projeto continua `koinonia-ai-assistant` e o contrato da API não muda
