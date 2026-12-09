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
