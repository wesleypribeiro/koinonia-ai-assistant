# Spec Delta

## MODIFIED Requirements

### Requirement: Layout console JARVIS escuro, mobile-first

O sistema SHALL apresentar a conversa num console escuro fixo (fundo azul-noite quase preto, acento ciano), em coluna única centralizada, mobile-first: cabeçalho com título e botão de tela cheia, faixa de status do provedor, esfera central, linha de estado e latência, histórico da sessão e compositor fixo embaixo. O título do projeto, o status do provedor e a URL do backend SHALL continuar visíveis na página — exceto em modo de gravação (change `reels-recording`), quando a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia ficam ocultos e o título continua visível.

#### Scenario: Página abre como console escuro

- **WHEN** a página inicial carrega
- **THEN** a interface é um console escuro com a esfera no centro, o histórico e o compositor, sem rolagem horizontal em telas de 360 px de largura

#### Scenario: Conversa funciona no celular

- **WHEN** a página é aberta num celular em formato vertical
- **THEN** a esfera, o histórico e o compositor cabem na tela, os botões têm tamanho de toque adequado e não há rolagem horizontal

#### Scenario: Elementos técnicos ocultos em modo de gravação

- **WHEN** o modo de gravação está ativo
- **THEN** a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia não aparecem na página, e o título continua visível

## ADDED Requirements

### Requirement: Indicador de espera com três pontinhos animados

O sistema SHALL exibir um indicador de espera na conversa — uma bolha da assistente com três pontinhos animados — desde o envio da mensagem (por texto ou por voz) até o início da revelação do primeiro trecho da resposta. O indicador SHALL sumir quando o primeiro trecho começa a ser revelado (quando o áudio dele começa a tocar). Com `prefers-reduced-motion`, os pontos SHALL ficar estáticos, sem animação. A espera SHALL continuar sendo anunciada pela linha de estado (`role="status"`, "Processando…"); o indicador em si SHALL ser `aria-hidden`, para não duplicar o anúncio ao leitor de tela.

#### Scenario: Pontinhos aparecem enquanto a resposta é aguardada

- **WHEN** o usuário envia uma mensagem de texto
- **THEN** a bolha com os três pontinhos animados aparece no histórico até o primeiro trecho da resposta começar a ser revelado

#### Scenario: Pontinhos aparecem no fluxo de voz

- **WHEN** o usuário grava um áudio e para a gravação
- **THEN** os pontinhos aparecem durante a transcrição e a espera pela resposta, e somem quando o primeiro trecho começa a ser revelado

#### Scenario: Pontinhos somem quando a resposta começa

- **WHEN** o áudio do primeiro trecho começa a tocar
- **THEN** o primeiro trecho do texto é revelado e o indicador de espera some

#### Scenario: Pontos estáticos com movimento reduzido

- **WHEN** o navegador está configurado com `prefers-reduced-motion`
- **THEN** os três pontos ficam estáticos, sem animação
