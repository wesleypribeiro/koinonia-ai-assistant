# Design — lista-local-tarefas

## Contexto

O backend é FastAPI, sem estado: `POST /chat` recebe o histórico da sessão (que vive no frontend), monta as mensagens com o system prompt e chama `chat.completions.create` em `apps/api/app/services/llm.py`, devolvendo o texto da resposta. O frontend então sintetiza a resposta em trechos e toca com o texto sincronizado.

Esta change adiciona a primeira capacidade de **ação** da assistente: uma lista local de tarefas comandada por voz e texto. Decisão de escopo do Wesley em 2026-12-17: só a lista local dentro do projeto; calendário externo e automação residencial ficam fora.

## Decisões de desenho

### 1. Tool calling no serviço de LLM, com laço limitado

O `llm.py` passa a enviar as definições das ferramentas junto das mensagens. Se o modelo responder pedindo chamadas de ferramenta (`tool_calls`), o backend executa cada uma, devolve os resultados como mensagens `role: "tool"` e chama o modelo de novo, até ele responder com texto ou o laço atingir o limite de **4 rodadas de ferramentas** por resposta. Ao atingir o limite, a última resposta do modelo é usada como está (ou uma mensagem de erro amigável, se não houver texto) — nunca um laço infinito gastando chamadas pagas.

As ferramentas são definidas num módulo próprio (`apps/api/app/services/tools.py` ou pacote equivalente), separadas do serviço de LLM: o `llm.py` sabe executar o laço; quem sabe o que cada ferramenta faz é o módulo de ferramentas. Isso mantém a porta aberta para ferramentas futuras (calendário, luzes) sem reescrever o laço — mas nenhuma ferramenta além das da lista entra nesta change.

Erros de ferramenta (argumento inválido, tarefa não encontrada, título ambíguo) **não** viram HTTP 500: viram um resultado de erro para o modelo, que explica o problema na resposta falada ("não achei nenhuma tarefa com esse nome"). Só falha do próprio LLM (rede, chave, cota) segue o caminho de erro atual, sem apagar o histórico.

### 2. Ferramentas da lista

| Ferramenta        | Argumentos                                                         | Resultado para o modelo                                   |
| ----------------- | ------------------------------------------------------------------ | --------------------------------------------------------- |
| `criar_tarefa`    | `titulo` (obrigatório), `vencimento` (ISO 8601 com fuso, opcional) | A tarefa criada, com id e vencimento formatado            |
| `listar_tarefas`  | `periodo`: `hoje` \| `pendentes` \| `todas` (padrão `hoje`)        | Lista com id, título, vencimento e estado                 |
| `concluir_tarefa` | `id` ou `titulo`                                                   | A tarefa concluída, ou erro de ambiguidade/não encontrada |
| `apagar_tarefa`   | `id` ou `titulo`                                                   | Confirmação do que foi apagado, ou erro equivalente       |

Concluir/apagar por título: o backend procura correspondência (sem diferenciar maiúsculas/acentos). Uma única correspondência executa; nenhuma ou várias devolvem erro listando as candidatas, para o modelo perguntar qual é. O modelo recebe os ids ao listar, então o caminho normal é concluir/apagar por id logo depois de listar.

Apagar pede confirmação na conversa: o system prompt instrui o modelo a confirmar antes ("apago a tarefa do dentista?") e só chamar `apagar_tarefa` depois do sim. Sem trava dura no backend na v1 — é uma lista pessoal local, e a confirmação conversacional cobre o erro de transcrição mais comum.

### 3. Armazenamento: JSON local, escrita atômica

As tarefas vivem num arquivo JSON local:

- Caminho: `TASKS_FILE_PATH` (padrão `apps/api/data/tarefas.json`, resolvido em relação ao diretório do backend, como o `.env`).
- O diretório `apps/api/data/` entra no `.gitignore` — a lista é dado pessoal, nunca vai para o repositório público.
- Formato: `{ "tarefas": [ { "id", "titulo", "vencimento", "concluida", "criada_em", "concluida_em" } ] }`, com ids curtos estáveis (ex.: `t-1a2b3c` ou sequencial — detalhe de implementação, desde que estável e único).
- Escrita atômica: grava em arquivo temporário no mesmo diretório e faz rename por cima. Leitura tolerante: arquivo ausente = lista vazia; arquivo corrompido = erro explícito no log e lista vazia **sem apagar o arquivo** (o Wesley decide o que fazer; o backend não destrói dado em silêncio).
- Um único processo escreve (o backend); sem trava de arquivo além de um lock em memória para chamadas simultâneas.

SQLite foi descartado na proposta (decisão 2): a lista é pequena, as consultas são triviais e o JSON é inspecionável à mão.

### 4. Data, hora e fuso

- `TASKS_TIMEZONE` (padrão `America/Sao_Paulo`) define o fuso da lista. Vencimentos são guardados em ISO 8601 com deslocamento (ex.: `2026-12-18T14:00:00-03:00`).
- A cada chamada do `/chat`, o backend acrescenta ao contexto uma linha de sistema com a data/hora atuais nesse fuso ("Agora é quinta-feira, 2026-12-17 00:23 (America/Sao_Paulo)"), para o modelo resolver "hoje", "amanhã às 9h" e "daqui a uma hora" ao preencher o `vencimento`.
- "Tarefas do dia" (`periodo: hoje`): pendentes com vencimento hoje (no fuso da lista), mais pendentes sem vencimento, mais as concluídas hoje (para ela poder dizer "você já fez X"). Ordenadas por vencimento, sem vencimento por último.
- Vencimento no passado é aceito (a tarefa nasce vencida e aparece na lista) — quem decide é o Wesley, não o backend. Vencimento inválido (texto que não é data) é erro de ferramenta, explicado pelo modelo.

### 5. Contrato da API

- `POST /chat`: continua recebendo o histórico e devolvendo o texto. Ganha o campo opcional `actions`: lista das ações executadas nesta resposta (`{ "tool": "criar_tarefa", "summary": "Tarefa criada: comprar leite" }`). Frontend antigo ignora o campo; o painel usa o campo como sinal para recarregar a lista.
- `GET /tasks`: devolve a lista atual completa (mesmo formato do arquivo, sem campos internos). Somente leitura na v1 — escrita só pelas ferramentas, para o comando por voz ser o único caminho e o comportamento ser um só.
- CORS: o `GET /tasks` segue as mesmas origens já liberadas (web local e origens Tauri).

### 6. Painel da lista no console (aprovado — decisão 3)

Um painel simples, somente leitura, no console — título, vencimento e estado de cada tarefa pendente (e as concluídas de hoje, riscadas), recolhível, sem quebrar o modo Reels 9:16 (some junto com a faixa de status no modo de gravação, ou fica fora do enquadramento — detalhe a fechar na implementação com a auditoria de acessibilidade). Recarrega ao abrir e quando uma resposta do `/chat` traz `actions`. Sem botões de ação na v1: concluir/apagar continua por voz/texto.

### 7. Disparo do lembrete (fora da v1 — decisão 1)

Fora da v1 por decisão de Wesley em 2026-12-17: nada de agendador, polling ou fala sem pedido. A tarefa com vencimento é lida quando o Wesley pergunta. Se ele quiser o disparo numa fase seguinte, o desenho é: o frontend consulta `GET /tasks` periodicamente com o app aberto, e ao vencer uma tarefa não avisada, sintetiza "Lembrete: ..." pelo fluxo atual e marca como avisada (campo novo no arquivo). Registrado aqui como desenho da fase seguinte; não implementar nesta change.

## Testes

- **Armazenamento** (pytest, arquivo temporário): criar/listar/concluir/apagar, persistência entre instâncias, arquivo ausente, arquivo corrompido (não apaga), escrita atômica.
- **Ferramentas** (pytest): validação de argumentos, vencimento inválido, concluir/apagar por id, por título único, ambíguo e inexistente; filtro `hoje`/`pendentes`/`todas` com relógio falso.
- **Laço de tool calling** (pytest, cliente OpenAI falso): resposta direta sem ferramenta; uma rodada de ferramenta e resposta; várias ferramentas numa resposta; erro de ferramenta explicado sem HTTP 500; limite de rodadas respeitado; `actions` na resposta do `/chat`.
- **Frontend** (painel): render da lista, recarga após `actions`, acessibilidade (rótulos, contraste, `prefers-reduced-motion`, celular vertical sem rolagem horizontal).
- Nenhum teste chama a OpenAI, o Edge TTS ou o RVC de verdade.

## Riscos e limites honestos

- **O modelo pode errar a ferramenta ou os argumentos** (criar quando era para listar, título trocado por erro de transcrição). A confirmação falada ("adicionei comprar leite") e o painel visual são a rede de segurança; apagar pede confirmação antes.
- **Latência**: comando com ferramenta = uma chamada a mais ao modelo. Com RVC local, a resposta completa pode levar ~10 s; os pontinhos cobrem a espera e o texto continua sincronizado com o áudio.
- **A lista é só do Fedora**: sem sincronização; o Android alcança o backend pela Wi-Fi de casa, como hoje.
- **Sem disparo na v1**: "lembrete" não toca sozinho — ela só lê quando perguntada (decisão 1).

### Reteste de exclusão em 19/12/2026

Em duas conversas sintéticas de sete turnos com armazenamento temporário e reinício entre requisições, a confirmação de exclusão da tarefa de amanhã acionou a ferramenta em apenas uma. A causa exata não foi determinada. Tornar explícito no contexto do modelo que a consulta de identificação deve abranger todos os prazos e que o histórico não carrega os ids das ferramentas. Preservar o contrato da v1, com confirmação pela conversa.
