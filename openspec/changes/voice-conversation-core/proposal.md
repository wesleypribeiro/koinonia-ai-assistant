# Proposal — voice-conversation-core

## Why

Com a fundação pronta, o projeto ainda não conversa. Sem um núcleo de conversa, não há nada para o RVC transformar, nenhuma interface JARVIS para reagir e nenhum conteúdo para gravar no Reels.

Esta change cria o núcleo: conversar por texto, falar e ouvir a resposta em português brasileiro, com personalidade configurável e histórico durante a sessão. A voz personalizada (RVC) vem depois, como uma camada sobre o áudio que este núcleo já produz — por isso o pipeline de áudio é desenhado aqui com um ponto de extensão explícito, sem implementar RVC agora.

## What Changes

- Conversa por texto com o LLM (OpenAI API, somente no backend), com histórico da sessão e personalidade configurável por system prompt.
- Reconhecimento de fala: o usuário fala, o áudio é transcrito e a transcrição vira a mensagem enviada ao LLM.
- Síntese de fala em português brasileiro com Edge TTS: a resposta do LLM é falada e reproduzida no navegador.
- Orquestração voz → texto → LLM → voz, com estados visíveis de escuta, processamento e fala, e tratamento explícito de erro quando um provedor falha.
- Testes automatizados com mocks para OpenAI API, Whisper e Edge TTS — nenhum teste SHALL chamar um serviço externo real.
- Não cria conversão RVC, seleção de provedor, pré-carregamento de modelos, conversão segmentada, interface JARVIS, esfera animada, modo tela cheia ou gravação de Reels. Essas são changes futuras.

## Capabilities

### New Capabilities

- `conversacao`: conversa por texto com LLM, system prompt configurável e histórico durante a sessão.
- `reconhecimento-fala`: transcrição de áudio falado pelo usuário para texto em português brasileiro.
- `sintese-fala`: síntese da resposta em áudio falado em português brasileiro.

### Modified Capabilities

- Nenhuma. As capabilities da fundação (`estrutura-projeto`, `qualidade-testes`, `seguranca-configuracao`) não mudam de comportamento; esta change apenas usa a base que elas definem.

## Impact

- **Código novo:** endpoints no backend para chat, transcrição e síntese; serviços de LLM, STT e TTS no backend; interface de conversa no frontend (texto + voz), com reprodução de áudio e estados de processamento.
- **Dependências novas:** cliente OpenAI (API) e `edge-tts` no backend; gravação de áudio no navegador (MediaRecorder) no frontend. Versões a fixar na aplicação.
- **Sistemas afetados:** OpenAI API (LLM e Whisper) e Edge TTS, somente pelo backend. Nenhuma chave sai do backend.
- **Custos:** chamadas à OpenAI API passam a gerar custo por uso; a change não define limite de gasto — isso é uma decisão de operação, fora do escopo.
