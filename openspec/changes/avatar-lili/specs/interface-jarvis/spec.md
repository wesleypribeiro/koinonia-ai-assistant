# Spec Delta

## MODIFIED Requirements

### Requirement: Layout console JARVIS escuro, mobile-first

O sistema SHALL apresentar a conversa num console escuro fixo (fundo azul-noite quase preto, acento ciano), em coluna única centralizada, mobile-first: cabeçalho com título e botão de tela cheia, faixa de status do provedor, avatar central da Lili, linha de estado e latência, histórico da sessão e compositor fixo embaixo. O título do console SHALL ser "Lili AI" (a persona; o projeto continua `koinonia-ai-assistant`). O status do provedor e a URL do backend SHALL continuar visíveis na página — exceto em modo de gravação (change `reels-recording`), quando a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia ficam ocultos e o título continua visível.

#### Scenario: Página abre como console escuro

- **WHEN** a página inicial carrega
- **THEN** a interface é um console escuro com o avatar no centro, o histórico e o compositor, sem rolagem horizontal em telas de 360 px de largura

#### Scenario: Conversa funciona no celular

- **WHEN** a página é aberta num celular em formato vertical
- **THEN** o avatar, o histórico e o compositor cabem na tela, os botões têm tamanho de toque adequado e não há rolagem horizontal

#### Scenario: Elementos técnicos ocultos em modo de gravação

- **WHEN** o modo de gravação está ativo
- **THEN** a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia não aparecem na página, e o título continua visível

### Requirement: Esfera animada reage ao áudio real

O sistema SHALL exibir como elemento central o avatar da Lili (spec `avatar-lili`), cuja boca e movimento seguem o nível de áudio real medido em tempo real: do microfone enquanto grava e da reprodução enquanto fala. Quando o modelo do avatar não está disponível, o sistema SHALL exibir a esfera animada central no lugar do avatar, cuja escala e brilho seguem o nível de áudio real medido em tempo real. Sem áudio, a esfera SHALL ficar estática no estado base. A animação SHALL ser desativada com `prefers-reduced-motion`. A esfera SHALL NOT ser animada por temporizador ou por valores inventados.

#### Scenario: Avatar reage ao áudio real

- **WHEN** a assistente fala a resposta com o modelo disponível
- **THEN** a boca do avatar se move seguindo o volume do áudio reproduzido

#### Scenario: Esfera pulsa com a voz do microfone (fallback)

- **WHEN** o modelo do avatar não está disponível e o usuário grava áudio pelo microfone
- **THEN** a esfera pulsa seguindo o volume da voz captada

#### Scenario: Esfera pulsa com a voz da assistente (fallback)

- **WHEN** o modelo do avatar não está disponível e a assistente fala a resposta
- **THEN** a esfera pulsa seguindo o volume do áudio reproduzido

#### Scenario: Esfera estática no silêncio

- **WHEN** não há áudio sendo captado nem reproduzido
- **THEN** a esfera fica estática no estado base

#### Scenario: Movimento reduzido desativa a animação

- **WHEN** o navegador está configurado com `prefers-reduced-motion`
- **THEN** a esfera não se anima
