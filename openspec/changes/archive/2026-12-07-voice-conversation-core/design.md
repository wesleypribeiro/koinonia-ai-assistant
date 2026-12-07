# Design — voice-conversation-core

## Context

Ver `proposal.md` — Why. Estado atual: fundação arquivada em `openspec/changes/archive/2026-12-07-project-foundation/`, com specs promovidas para `openspec/specs/`. O backend tem apenas `GET /health`; o frontend tem apenas uma página placeholder. Restrições:

- Chaves de API somente no backend; nada de segredo no frontend.
- Testes com mocks para serviços externos; nenhum teste chama OpenAI, Whisper ou Edge TTS de verdade.
- O RVC vem depois e precisa receber o áudio do TTS; o pipeline de áudio desta change não pode dificultar essa camada.
- Sem autenticação, banco de dados ou memória de longo prazo (fora do MVP).

## Goals / Non-Goals

**Goals:**

- Uma conversa completa por voz funcionando de ponta a ponta, com texto como fallback visível.
- Personalidade trocável sem mudar código de conversa.
- Erros de provedor visíveis e sem perda do histórico da sessão.
- Pipeline de áudio com um ponto de extensão claro para o RVC.

**Non-Goals:**

- Conversão RVC, seleção de provedor e pré-carregamento de modelos.
- Conversão segmentada e indicadores de latência detalhados (pertencem a `voice-provider-selection`).
- Interface JARVIS, esfera animada, histórico persistente e modo tela cheia.
- Streaming de resposta do LLM (a resposta é entregue completa nesta change).
- Limite de gasto, rate limiting e autenticação.

## Decisions

### 1. Backend sem estado; histórico vive no frontend durante a sessão

**Decisão:** o frontend mantém o histórico da conversa em memória durante a sessão e envia o histórico junto com cada nova mensagem. O backend não guarda sessão nem histórico entre requisições.

**Racional:** mantém o backend sem estado e coerente com a exclusão de banco de dados e memória de longo prazo. Recarregar a página limpa o histórico, que é o comportamento especificado.

**Alternativas consideradas:**
- Sessão em memória no backend — rejeitado: cria estado no servidor sem necessidade e complica o reinício do processo Python persistente do RVC no futuro.

### 2. STT com OpenAI Whisper API, pelo backend — decisão a confirmar na aprovação

**Decisão:** o áudio gravado no navegador é enviado ao backend, que o transcreve com a Whisper API e devolve o texto. A interface de transcrição é abstraída, para que o provedor possa ser trocado sem mudar o frontend.

**Racional:** a Whisper API já faz parte da stack declarada (OpenAI API), tem boa precisão em português brasileiro e produz um arquivo de áudio que o pipeline futuro (RVC) pode reutilizar. Evita a variação entre navegadores da Web Speech API.

**Alternativas consideradas:**
- Web Speech API no navegador — rejeitado como implementação principal: precisão e disponibilidade variam por navegador e não há áudio para reutilizar; fica como alternativa futura, atrás da mesma interface.
- Whisper local — rejeitado nesta change: não está na stack declarada e adicionaria um modelo local antes do RVC.

**Atenção:** o contexto original não nomeava o provedor de STT. Se Wesley preferir a Web Speech API, esta decisão muda antes da implementação, sem mudar os requisitos de comportamento.

### 3. LLM com OpenAI API, modelo configurável por variável de ambiente

**Decisão:** o backend chama a OpenAI API com o modelo definido por variável de ambiente (`OPENAI_MODEL`), sem versão fixada na especificação. O system prompt também é configurável por ambiente/configuração, não fixo no código.

**Racional:** evita travar a spec a um modelo que pode mudar antes da aplicação e permite trocar personalidade sem reescrever a conversa.

**Alternativas consideradas:**
- Modelo fixo na spec — rejeitado: a spec descreve comportamento, não versão de modelo.
- System prompt editável na interface nesta change — rejeitado: a interface de configurações pertence a `voice-provider-selection`; aqui a configuração é por ambiente.

### 4. TTS com Edge TTS, voz pt-BR configurável, áudio servido pelo backend

**Decisão:** o backend gera o áudio com Edge TTS (voz em português brasileiro, configurável por variável de ambiente) e o devolve ao frontend, que o reproduz. O áudio gerado passa por um ponto de extensão explícito no backend — a camada onde o RVC será inserido depois — sem que o frontend precise saber se houve conversão.

**Racional:** Edge TTS está na stack declarada, não exige chave e produz o áudio que o RVC vai transformar. O ponto de extensão evita retrabalho quando `rvc-provider-local` chegar.

**Alternativas consideradas:**
- TTS no navegador (SpeechSynthesis) — rejeitado: vozes variam por sistema e não há áudio para o RVC converter.
- Gerar o áudio no frontend com Edge TTS — rejeitado: Edge TTS é Python e pertence ao backend.

### 5. Endpoints separados por responsabilidade

**Decisão:** três endpoints no backend — chat (texto + histórico → resposta), transcrição (áudio → texto) e síntese (texto → áudio). O frontend orquestra: voz vira texto, texto vira resposta, resposta vira áudio.

**Racional:** cada endpoint pode ser testado e mockado isoladamente, e o RVC pode interceptar apenas o caminho da síntese depois.

**Alternativas consideradas:**
- Um único endpoint que faz tudo — rejeitado: acopla STT, LLM e TTS e impede testar ou falhar cada etapa separadamente.

### 6. Falha de um provedor não apaga a conversa

**Decisão:** se o TTS falhar, a resposta em texto continua visível com aviso de voz indisponível; se o LLM falhar, a mensagem do usuário permanece no histórico e o erro é mostrado; se o STT falhar, nada é enviado ao LLM. Nenhuma falha apaga o histórico da sessão.

**Racional:** para gravação de Reels e demonstração, um erro parcial não pode destruir a sessão inteira.

## Risks / Trade-offs

- **Latência da conversa por voz (STT + LLM + TTS em sequência)** → Mitigação: nesta change a latência é apenas observável (a interface mostra os estados); a otimização com segmentação pertence a `voice-provider-selection` e a validação a `benchmark-validation`.
- **Custo da OpenAI API (LLM + Whisper)** → Mitigação: nenhuma chamada em testes (mocks obrigatórios); o custo real é de operação e fica fora da spec.
- **Áudio gravado no navegador em formato incompatível** → Mitigação: o backend valida o arquivo de áudio recebido e rejeita formatos inválidos com erro explícito.
- **Voz do Edge TTS soar diferente da voz final com RVC** → Mitigação: esperado; o RVC é uma camada posterior e a voz base do TTS é apenas a entrada dele.
- **System prompt configurável por ambiente parecer pouco prático** → Mitigação: a edição pela interface chega em `voice-provider-selection`; aqui o requisito é apenas que a personalidade seja configurável sem mudar código.

## Migration Plan

Não há migração de dados: o histórico é somente da sessão e não persiste. Rollback é remover os novos endpoints e a interface de conversa, mantendo a fundação intacta.

## Open Questions

- **Modelo exato da OpenAI e voz exata do Edge TTS:** fixar no início da aplicação e registrar no `README.md`; não muda specs, design ou tarefas.
- **Formato de áudio da gravação (webm/opus ou wav):** decidir na aplicação conforme o que o navegador entrega e a Whisper API aceita; a validação no backend cobre o formato escolhido.
- **Limite de tamanho do áudio e do histórico enviado por requisição:** definir na aplicação com valores documentados; se um limite for atingido, o erro SHALL ser explícito.
