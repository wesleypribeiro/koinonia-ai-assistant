# Proposal — lista-local-tarefas

## Why

A assistente hoje só conversa: ouve, transcreve, responde com o LLM e fala com a voz convertida. Ela não executa nada — não lê uma lista, não cria um lembrete, não marca nada como feito. Com a palavra de ativação "Lili" funcionando, o passo natural é o que a Alexa faz: falar um comando e ela executar.

O Wesley perguntou, em 2026-12-17, se a assistente poderia executar comandos de voz — ler as tarefas do dia, criar um lembrete, apagar as luzes — e decidiu o escopo:

> "Vamos criar só uma lista local simples dentro do próprio projeto, os outros exemplos que eu citei podemos deixar de fora"

Ou seja: **uma lista local de tarefas/lembretes, dentro do próprio projeto, comandada por voz e texto**. Integração com calendário externo (Google Calendar/Tasks) e automação residencial (luzes) ficam fora desta change — e continuam fora do MVP, como já estava registrado. Nada de conta nova, OAuth ou dispositivo inteligente: a lista vive num arquivo local no Fedora, ao lado do backend.

O que falta, em ordem de impacto:

1. **O LLM não tem ferramentas.** O `apps/api/app/services/llm.py` chama `chat.completions.create` só com texto. Sem tool calling, o modelo não tem como pedir uma ação ao backend — ele só pode responder falando, mesmo quando o pedido é "adiciona comprar leite na lista".
2. **Não existe onde guardar a lista.** O backend é sem estado por desenho: o histórico da conversa vive no frontend e some ao fechar a página. Uma lista de tarefas precisa persistir entre sessões, num arquivo local que nunca entra no repositório público.
3. **A assistente não sabe que dia é hoje.** "Tarefas do dia" e "amanhã às 9h" exigem que o backend informe a data e a hora atuais ao modelo a cada conversa, no fuso do Wesley (America/Sao_Paulo).

## What Changes

- **Tool calling no backend**: o serviço de LLM passa a oferecer ferramentas ao modelo e a executar o que ele pedir, num laço limitado (no máximo 4 chamadas de ferramenta por resposta). As ferramentas desta change são as da lista: `criar_tarefa`, `listar_tarefas`, `concluir_tarefa` e `apagar_tarefa`. Erro de ferramenta não derruba a conversa: o erro volta para o modelo, que explica o problema falando.
- **Lista local persistida em arquivo**: as tarefas ficam num arquivo JSON local (caminho configurável por `TASKS_FILE_PATH`, padrão `apps/api/data/tarefas.json`), fora do Git. Cada tarefa tem título, vencimento opcional (data/hora), estado (pendente/concluída) e datas de criação/conclusão. Escrita atômica (arquivo temporário + rename) para não corromper a lista numa queda de energia.
- **Comandos por voz e texto, pelo fluxo que já existe**: "Lili, adiciona comprar leite", "quais são minhas tarefas de hoje?", "marca o leite como feito", "apaga a tarefa do dentista". Nada muda na ativação, na transcrição, na síntese ou no avatar — a ação acontece dentro do `/chat`.
- **Data e hora atuais no contexto**: a cada chamada, o backend informa ao modelo a data/hora de agora (fuso configurável por `TASKS_TIMEZONE`, padrão `America/Sao_Paulo`), para ele resolver "hoje", "amanhã" e "daqui a uma hora" ao criar e listar tarefas.
- **Resposta do `/chat` ganha as ações executadas**: além do texto, a resposta lista o que foi feito (ferramenta + resumo), para a interface poder reagir — por exemplo, atualizar um painel da lista. Compatível com o frontend atual, que ignora o campo novo.
- **Endpoint de leitura `GET /tasks`**: devolve a lista atual, para o painel da interface (se aprovado) e para conferência manual. Escrita continua só pelas ferramentas (voz/texto) na v1.
- **Testes automatizados com mocks**: nenhum teste SHALL chamar a OpenAI de verdade. O laço de tool calling é testado com o cliente do LLM falso; o armazenamento, com arquivo temporário.
- **Documentação atualizada**: `README.md` (comandos da lista, onde o arquivo fica), `ARCHITECTURE.md` (módulo de ferramentas e de tarefas), `openspec/project.md` e o ROADMAP (a lista local entra; automação residencial e calendário externo continuam fora).

## Decisões para o Wesley

Quatro decisões, com a minha recomendação em cada uma. Nada é implementado antes da aprovação.

1. **O lembrete dispara falando na hora marcada?** Recomendação: **não na v1**. A v1 cria, lista, conclui e apaga por comando; a tarefa com vencimento aparece em "tarefas do dia" e ela lê o horário. Disparar falando exige agendador, reprodução sem ninguém pedir e o app aberto/visível — é uma fase seguinte, se você quiser. Alternativa: incluir o disparo já nesta change, só com o app aberto.
2. **Armazenamento: JSON ou SQLite?** Recomendação: **JSON local**. Um arquivo legível, fácil de conferir e de apagar, sem dependência nova; a lista é pequena e só o backend escreve nela. SQLite só valeria a pena com consultas complexas, que não existem aqui.
3. **Painel visual da lista no console?** Recomendação: **sim, simples e somente leitura**. Ajuda a conferir o que ela entendeu e fica ótimo no Reels ("adiciona comprar leite" e a lista atualiza na tela). Ações continuam por voz/texto; o painel só mostra. Alternativa: sem painel, só voz — menos código de interface.
4. **Vencimento opcional nas tarefas?** Recomendação: **sim**. Sem vencimento, "tarefas do dia" não significa nada. Com vencimento opcional, "comprar leite" entra sem hora e "dentista amanhã às 14h" entra com hora; a lista do dia mostra as de hoje mais as pendentes sem vencimento.

## Fora do escopo

- Calendário/tarefas externos (Google Calendar, Google Tasks, Todoist) e qualquer OAuth.
- Automação residencial (luzes, tomadas, Home Assistant, Tuya).
- Disparo falado do lembrete na hora marcada (decisão 1; fase seguinte se aprovado).
- Múltiplas listas, etiquetas, prioridades, recorrência ("toda segunda") e compartilhamento.
- Editar tarefa existente por comando (apagar e recriar cobre o caso na v1).
- Sincronização entre aparelhos: a lista vive no backend do Fedora; o Android alcança pela Wi-Fi de casa, como o resto.

## Impacto

- **Backend**: `llm.py` ganha o laço de tool calling; módulos novos de tarefas (armazenamento) e ferramentas (definições + execução); `/chat` devolve também as ações; novo `GET /tasks`; variáveis novas `TASKS_FILE_PATH` e `TASKS_TIMEZONE` (com padrões, documentadas no `.env.example`).
- **Frontend**: no máximo o painel de leitura da lista (decisão 3) e o consumo do campo de ações da resposta. Conversa, avatar, escuta e modo Reels não mudam.
- **Latência**: um comando com ferramenta faz uma ida a mais ao modelo (pedir a ação → executar → responder). A resposta falada continua segmentada como hoje; o indicador de pontinhos cobre a espera.
- **Privacidade e segurança**: a lista é um arquivo local, fora do Git (`.gitignore`), sem credencial nova. Os argumentos das ferramentas são validados no backend antes de executar; apagar pede confirmação na conversa (instrução no system prompt), sem trava dura.
- **Testes**: backend com LLM falso e arquivo temporário; frontend do painel, se aprovado. Nenhum teste chama serviço externo.
