# Interface Jarvis

## Purpose

Definir a interface futurista inspirada no JARVIS para a conversa: console escuro com esfera animada central reagindo ao áudio real, histórico da sessão visível e modo tela cheia, mantendo tudo o que a conversa já faz (texto, voz, reprodução segmentada, latência e tratamento de erros) e funcionando no celular, para servir de base visual ao Reels da Koinonia Dev.

## Requirements

### Requirement: Layout console JARVIS escuro, mobile-first

O sistema SHALL apresentar a conversa num console escuro fixo (fundo azul-noite quase preto, acento ciano), em coluna única centralizada, mobile-first: cabeçalho com título e botão de tela cheia, faixa de status do provedor, esfera central, linha de estado e latência, histórico da sessão e compositor fixo embaixo. O título do projeto, o status do provedor e a URL do backend SHALL continuar visíveis na página.

#### Scenario: Página abre como console escuro

- **WHEN** a página inicial carrega
- **THEN** a interface é um console escuro com a esfera no centro, o histórico e o compositor, sem rolagem horizontal em telas de 360 px de largura

#### Scenario: Conversa funciona no celular

- **WHEN** a página é aberta num celular em formato vertical
- **THEN** a esfera, o histórico e o compositor cabem na tela, os botões têm tamanho de toque adequado e não há rolagem horizontal

### Requirement: Esfera animada reage ao áudio real

O sistema SHALL exibir uma esfera animada central cuja escala e brilho seguem o nível de áudio real medido em tempo real: do microfone enquanto grava e da reprodução enquanto fala. Sem áudio, a esfera SHALL ficar estática no estado base. A animação SHALL ser desativada com `prefers-reduced-motion`. A esfera SHALL NOT ser animada por temporizador ou por valores inventados.

#### Scenario: Esfera pulsa com a voz do microfone

- **WHEN** o usuário grava áudio pelo microfone
- **THEN** a esfera pulsa seguindo o volume da voz captada

#### Scenario: Esfera pulsa com a voz da assistente

- **WHEN** a assistente fala a resposta
- **THEN** a esfera pulsa seguindo o volume do áudio reproduzido

#### Scenario: Esfera estática no silêncio

- **WHEN** não há áudio sendo captado nem reproduzido
- **THEN** a esfera fica estática no estado base

#### Scenario: Movimento reduzido desativa a animação

- **WHEN** o navegador está configurado com `prefers-reduced-motion`
- **THEN** a esfera não se anima

### Requirement: Histórico da sessão visível com rolagem automática

O sistema SHALL exibir o histórico da sessão numa área rolável dedicada, visível durante a conversa, e SHALL rolar automaticamente para a mensagem mais recente sempre que uma mensagem nova chega. O comportamento do histórico não muda: vive na memória da sessão, é enviado ao LLM e é limpo ao recarregar a página.

#### Scenario: Mensagem nova fica visível sem rolar manualmente

- **WHEN** uma mensagem nova chega numa conversa longa
- **THEN** o histórico rola até a mensagem mais recente

#### Scenario: Histórico da sessão permanece disponível

- **WHEN** o usuário envia várias mensagens na mesma sessão
- **THEN** todas as mensagens da sessão continuam visíveis no histórico

### Requirement: Modo tela cheia pelo aplicativo

O sistema SHALL oferecer um botão no cabeçalho que alterna o modo tela cheia do navegador (Fullscreen API), com o estado do botão sincronizado quando o usuário sai da tela cheia pelo Esc do navegador.

#### Scenario: Entrar em tela cheia pelo botão

- **WHEN** o usuário aciona o botão de tela cheia
- **THEN** o navegador entra em tela cheia e o botão passa a indicar a saída

#### Scenario: Sair da tela cheia pelo Esc

- **WHEN** o usuário sai da tela cheia com o Esc do navegador
- **THEN** o botão volta a indicar a entrada em tela cheia

### Requirement: Acessibilidade do console

O sistema SHALL manter, no console JARVIS: alvos de toque de no mínimo 44×44 px, foco visível em todos os controles, contraste de texto de no mínimo 4,5:1, rótulos em todos os controles, avisos com `aria-live` e a esfera com descrição acessível do estado. A cor SHALL NOT ser o único indicador de estado.

#### Scenario: Navegação por teclado

- **WHEN** o usuário navega pela interface só com o teclado
- **THEN** todos os controles são alcançáveis e o foco é visível

#### Scenario: Estado da conversa sem depender só da cor

- **WHEN** a assistente está ouvindo, processando ou falando
- **THEN** o estado é informado por texto além da animação e da cor da esfera
