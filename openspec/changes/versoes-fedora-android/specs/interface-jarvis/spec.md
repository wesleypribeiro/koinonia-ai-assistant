# Spec Delta

## MODIFIED Requirements

### Requirement: Layout console JARVIS escuro, mobile-first

O sistema SHALL apresentar a conversa num console escuro fixo (fundo azul-noite quase preto, acento ciano), em coluna única centralizada, mobile-first: cabeçalho com título e botão de tela cheia, faixa de status do provedor, avatar central da Lili, linha de estado e latência, histórico da sessão e compositor fixo embaixo. O título do console SHALL ser "Lili AI" (a persona; o projeto continua `koinonia-ai-assistant`). O console SHALL ganhar o indicador de escuta (spec `ativacao-por-voz`): o estado da escuta ("Ouvindo por 'Lili...'", "Ouvindo você...", "Escuta desligada") em texto, e o botão de ligar/desligar a escuta. O status do provedor e a URL do backend SHALL continuar visíveis na página — exceto em modo de gravação (change `reels-recording`), quando a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia ficam ocultos e o título continua visível.

#### Scenario: Página abre como console escuro

- **WHEN** a página inicial carrega
- **THEN** a interface é um console escuro com o avatar no centro, o histórico e o compositor, sem rolagem horizontal em telas de 360 px de largura

#### Scenario: Indicador de escuta visível no console

- **WHEN** a escuta está ligada e ninguém falou
- **THEN** o console mostra em texto que está ouvindo por "Lili...", além do estado da conversa

#### Scenario: Conversa funciona no celular

- **WHEN** a página é aberta num celular em formato vertical
- **THEN** o avatar, o histórico e o compositor cabem na tela, os botões têm tamanho de toque adequado e não há rolagem horizontal

#### Scenario: Elementos técnicos ocultos em modo de gravação

- **WHEN** o modo de gravação está ativo
- **THEN** a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia não aparecem na página, e o título continua visível

### Requirement: Acessibilidade do console

O sistema SHALL manter o console acessível: contraste ≥ 4,5:1, alvos de toque ≥ 44×44 px, foco visível, rótulos em todos os controles e estado anunciado por texto (`role="status"`), nunca só por animação ou cor. O botão de ligar/desligar a escuta SHALL ter rótulo ("Ligar escuta" / "Desligar escuta") e alvo de toque adequado. O indicador de escuta SHALL ser texto, não só cor ou animação. Com `prefers-reduced-motion`, a escuta SHALL funcionar igual — o indicador é texto e não depende de animação.

#### Scenario: Estado da conversa sem depender só da cor

- **WHEN** a assistente está ouvindo, processando ou falando
- **THEN** o estado é informado por texto além da animação e da cor da esfera

#### Scenario: Navegação por teclado

- **WHEN** o usuário navega pela interface só com o teclado
- **THEN** todos os controles são alcançáveis e o foco é visível

#### Scenario: Botão de escuta acessível

- **WHEN** o usuário navega pelo console com o teclado ou com o leitor de tela
- **THEN** o botão de escuta tem rótulo, recebe foco e seu estado (ligada/desligada) é anunciado

#### Scenario: Estado da escuta sem depender só da animação

- **WHEN** a escuta está ligada, ativada ou desligada
- **THEN** o estado é informado por texto além de qualquer animação ou cor
