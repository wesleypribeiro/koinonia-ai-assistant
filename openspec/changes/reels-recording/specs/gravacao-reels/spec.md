# Gravacao Reels

## Purpose

Definir o modo de gravação do console JARVIS para o Reels da Koinonia Dev: um estado dedicado da interface que esconde os elementos técnicos, enquadra o console em vídeo vertical 9:16 e guia a demonstração com falas fixas, combinando com o modo tela cheia — sem gravar vídeo no navegador, para que a tela fique pronta para captura externa.

## ADDED Requirements

### Requirement: Modo de gravação esconde os elementos técnicos

O sistema SHALL oferecer um modo de gravação ativado por um botão no cabeçalho ("Gravar Reels" / "Parar gravação", com `aria-pressed`). Em modo de gravação, o sistema SHALL remover da tela a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia; o título do projeto SHALL continuar visível. A esfera, o histórico, as linhas de estado e latência e o compositor SHALL continuar visíveis e funcionando. Um indicador "Gravando" (ponto vermelho + texto, nunca só a cor) SHALL aparecer no cabeçalho. Ao desativar o modo de gravação, a interface SHALL voltar ao estado normal.

#### Scenario: Ativar o modo de gravação esconde os elementos técnicos

- **WHEN** o usuário ativa o modo de gravação
- **THEN** a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia somem da tela, o título continua visível e o indicador "Gravando" aparece

#### Scenario: Desativar o modo de gravação restaura a interface

- **WHEN** o usuário desativa o modo de gravação
- **THEN** a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia voltam a aparecer e o indicador "Gravando" some

#### Scenario: Conversa continua funcionando em modo de gravação

- **WHEN** o modo de gravação está ativo e o usuário envia uma mensagem
- **THEN** a conversa funciona normalmente (texto, voz, reprodução segmentada, texto sincronizado, latência e tratamento de erros)

### Requirement: Enquadramento vertical 9:16 em modo de gravação

Em modo de gravação, o sistema SHALL limitar a largura do console a 9/16 da altura da viewport (`calc(100dvh * 9 / 16)`), centralizado, com o restante da tela em preto. Num celular em formato vertical, o console SHALL continuar ocupando a largura disponível. Fora do modo de gravação, o enquadramento SHALL NOT se aplicar.

#### Scenario: Console enquadrado em 9:16 no monitor

- **WHEN** o modo de gravação está ativo num monitor 16:9 em tela cheia
- **THEN** o console aparece como uma coluna vertical centralizada, com barras pretas laterais

#### Scenario: Console ocupa a largura no celular vertical

- **WHEN** o modo de gravação está ativo num celular em formato vertical
- **THEN** o console ocupa a largura disponível, sem rolagem horizontal

### Requirement: Fluxo guiado de demonstração com falas fixas

Em modo de gravação, o sistema SHALL exibir um painel de demonstração com 5 falas fixas em português brasileiro (apresentação da assistente, capacidades, o que é um modelo de voz RVC, piada curta, curiosidade sobre o espaço). Clicar numa fala SHALL enviar a mensagem pela conversa normal. Os botões de sugestão SHALL ficar desativados enquanto a conversa está ocupada. Fora do modo de gravação, o painel SHALL NOT ser exibido.

#### Scenario: Sugestão enviada pela conversa normal

- **WHEN** o usuário clica numa fala do painel de demonstração em modo de gravação
- **THEN** a mensagem é enviada e a assistente responde com voz e texto sincronizados, como numa mensagem digitada

#### Scenario: Sugestões desativadas durante a fala

- **WHEN** a assistente está falando
- **THEN** os botões de sugestão ficam desativados até a conversa voltar ao estado livre

#### Scenario: Painel ausente fora do modo de gravação

- **WHEN** o modo de gravação está desativado
- **THEN** o painel de demonstração não aparece na página

### Requirement: Modo de gravação combina com o modo tela cheia

Ativar o modo de gravação SHALL entrar em tela cheia (Fullscreen API) e desativar o modo de gravação SHALL sair da tela cheia. Se a tela cheia falhar, o modo de gravação SHALL continuar funcionando. Sair da tela cheia pelo Esc do navegador SHALL NOT desativar o modo de gravação.

#### Scenario: Ativar a gravação entra em tela cheia

- **WHEN** o usuário ativa o modo de gravação
- **THEN** o navegador entra em tela cheia e o console fica em modo de gravação

#### Scenario: Desativar a gravação sai da tela cheia

- **WHEN** o usuário desativa o modo de gravação
- **THEN** o navegador sai da tela cheia e a interface volta ao normal

#### Scenario: Tela cheia falha sem quebrar a gravação

- **WHEN** a chamada de tela cheia falha ao ativar o modo de gravação
- **THEN** o modo de gravação continua ativo e a interface não quebra

#### Scenario: Esc sai da tela cheia sem sair do modo de gravação

- **WHEN** o usuário sai da tela cheia com o Esc do navegador durante a gravação
- **THEN** o modo de gravação continua ativo

### Requirement: Sem captura de vídeo no navegador

O sistema SHALL NOT gravar vídeo no navegador: não há `MediaRecorder`, gravação de vídeo, upload nem edição no aplicativo. O modo de gravação SHALL apenas preparar a tela para captura externa (celular ou gravador de tela).

#### Scenario: Nenhuma captura é feita pelo aplicativo

- **WHEN** o modo de gravação está ativo
- **THEN** o aplicativo não grava, não envia e não armazena nenhum vídeo
