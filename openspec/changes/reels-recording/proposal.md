# Proposal — reels-recording

## Why

A interface JARVIS está pronta e verificada no navegador real: console escuro, esfera reagindo ao áudio real, histórico da sessão, tela cheia, texto sincronizado com o áudio. Mas gravar o Reels — o objetivo inicial do projeto — ainda exige improviso: esconder manualmente o que não deve aparecer no vídeo, enquadrar a tela para o formato vertical e inventar na hora o que dizer para a assistente. Cada gravação sai diferente, e nada na interface ajuda o Wesley a repetir a demonstração.

O que falta, em ordem de impacto para o Reels:

1. **Não há modo de gravação.** A tela normal mostra informações técnicas que não devem aparecer no vídeo — a faixa de status do provedor (nome, modelo, disponibilidade) e o rodapé com a URL do backend — e não há como escondê-las sem mexer no código. O botão de tela cheia também fica na tela, mesmo já estando em tela cheia.
2. **Não há enquadramento vertical.** O Reels é 9:16. Num monitor 16:9 em tela cheia, o console ocupa a largura toda; num celular, a tela é mais alta que 9:16. Não há nada que enquadre o console no formato do vídeo.
3. **Não há fluxo de demonstração.** O Wesley precisa improvisar as falas da gravação. Sem um roteiro na tela, a demonstração depende da memória do momento — e as falas que melhor mostram o produto (conversa por voz, voz personalizada, respostas com latência visível) nem sempre são as que vêm à cabeça na hora.
4. **O modo tela cheia não está ligado à gravação.** Entrar em tela cheia e preparar a tela são dois gestos separados; nada garante que a tela esteja cheia quando a gravação começa.

## What Changes

- **Modo de gravação (`RecordingToggle` no cabeçalho):** um estado dedicado da página, ativado por um botão com `aria-pressed` ("Gravar Reels" / "Parar gravação"). Ao ativar, o console entra no modo de gravação: a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia são removidos da tela; o título do projeto continua visível; a esfera, o histórico, as linhas de estado e latência e o compositor continuam como estão. Um indicador "Gravando" (ponto vermelho + texto, nunca só a cor) aparece no cabeçalho. Ao desativar, tudo volta ao normal.
- **Enquadramento vertical 9:16:** em modo de gravação, o console passa a ter largura máxima de 9/16 da altura da viewport (`calc(100dvh * 9 / 16)`), centralizado, com o restante da tela em preto. Num monitor em tela cheia, o console vira uma coluna vertical com barras pretas laterais — exatamente o quadro do Reels. Num celular em formato vertical, o console continua ocupando a largura disponível.
- **Fluxo guiado de demonstração (`DemoScript` + `lib/demo-script.ts`):** em modo de gravação, um painel de sugestões aparece acima do compositor, com 5 falas fixas em português brasileiro que demonstram o produto — apresentação da assistente, capacidades, o que é um modelo RVC, uma piada e uma curiosidade. Clicar numa sugestão envia a mensagem pela conversa normal (texto ou voz, conforme o fluxo existente), com os botões desativados enquanto a assistente está ocupada.
- **Combinação com o modo tela cheia:** ativar o modo de gravação entra em tela cheia (Fullscreen API) e desativar sai dela. Se a tela cheia falhar (ex.: sem gesto do usuário), o modo de gravação continua funcionando — a tela cheia é um complemento, não um pré-requisito. Sair da tela cheia pelo Esc do navegador NÃO desativa o modo de gravação (a captura é externa e continua).
- **Sem captura de vídeo no navegador:** o modo de gravação só prepara a tela para captura externa (celular ou gravador de tela). Não há `MediaRecorder`, gravação de vídeo, upload nem edição no aplicativo — decisão deliberada para não transformar o assistente num editor de vídeo.
- **Helper de tela cheia (`lib/fullscreen.ts`):** as chamadas guardadas à Fullscreen API (`requestFullscreen` / `exitFullscreen`) saem do `FullscreenToggle` para um módulo próprio, usado pelo botão de tela cheia e pelo modo de gravação — sem duplicar a lógica de guarda.
- Tudo o que já funciona é preservado: conversa por texto e voz, reprodução segmentada, texto sincronizado com o áudio, indicadores de latência, aviso de voz padrão e tratamento de erros, com os mesmos testes existentes passando.
- Testes automatizados com mocks para tudo que é novo — nenhum teste SHALL exigir navegador real, microfone ou tela cheia de verdade.
- Documentação atualizada: o `README.md` passa a descrever o modo de gravação, o enquadramento 9:16 e o fluxo de demonstração.

## Capabilities

### New Capabilities

- `gravacao-reels`: modo de gravação para o Reels, enquadramento vertical 9:16, fluxo guiado de demonstração e combinação com o modo tela cheia, sem captura de vídeo no navegador.

### Modified Capabilities

- `interface-jarvis`: o layout do console ganha o modo de gravação — em modo de gravação, a faixa de status do provedor, o rodapé com a URL do backend e o botão de tela cheia ficam ocultos; o título continua visível. Fora do modo de gravação, nada muda.

## Impact

- **Código alterado:** frontend — `apps/web/lib/fullscreen.ts` (novo, helper da Fullscreen API), `apps/web/lib/demo-script.ts` (novo, lista fixa de sugestões de demonstração), `apps/web/components/RecordingToggle.tsx` (novo), `apps/web/components/DemoScript.tsx` (novo), `apps/web/components/ChatConversation.tsx` (exibe o painel de demonstração em modo de gravação), `apps/web/components/FullscreenToggle.tsx` (passa a usar o helper), `apps/web/app/page.tsx` (estado do modo de gravação, enquadramento 9:16, esconde faixa de status, rodapé e botão de tela cheia em modo de gravação). Testes em `apps/web/lib/fullscreen.test.ts` (novo), `apps/web/lib/demo-script.test.ts` (novo), `apps/web/components/RecordingToggle.test.tsx` (novo), `apps/web/components/DemoScript.test.tsx` (novo), `ChatConversation.test.tsx`, `FullscreenToggle.test.tsx` e `page.test.tsx`. Backend: nenhuma mudança.
- **Dependências novas:** nenhuma.
- **Sistemas afetados:** somente a interface da conversa. Nenhuma mudança de contrato com o backend.
- **Pré-requisitos para a aplicação:** nenhum insumo novo.

## Nota sobre aprovação

Wesley dispensou a aprovação desta proposta em 2026-12-09 ("Sim, por favor", no mesmo esquema das changes anteriores). A proposta, o design, as tasks e os deltas de spec foram escritos antes do código de implementação, como exige o SDD, mas a implementação começa sem esperar aprovação.

## Impacto da não aprovação

Não aplicável — a aprovação foi dispensada por Wesley. Sem esta change, gravar o Reels continuaria exigindo esconder elementos manualmente, enquadrar a tela no olho e improvisar as falas de demonstração.
