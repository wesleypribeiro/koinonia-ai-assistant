# Tasks — lista-local-tarefas

> **Aprovada por Wesley em 2026-12-17, com as quatro recomendações da proposta:** (1) sem disparo falado do lembrete na v1; (2) armazenamento em JSON local; (3) painel visual somente leitura no console; (4) vencimento opcional nas tarefas. Escopo decidido por ele: só uma lista local simples dentro do projeto; calendário externo e automação residencial fora. Proposta, design e specs foram escritos antes de qualquer código, como exige o SDD.
>
> **Status da implementação (2026-12-17):** tarefas 1.1–4.1 implementadas e verificadas na VM — backend com armazenamento JSON atômico, as quatro ferramentas, laço de tool calling limitado a 4 rodadas, `actions` no `POST /chat`, `GET /tasks` somente leitura e painel recolhível no console (some no modo de gravação). Testes: **155 backend** (121 antes + 34 novos) e **242 frontend** (232 antes + 10 novos), typecheck, lint dos arquivos tocados, prettier e builds normal e `TAURI_BUILD=1` OK. O que NÃO foi verificado aqui: a 4.2 (comandos reais por voz/texto no Fedora, com a OpenAI de verdade e o painel no navegador/app real — é do Wesley) e a 4.3 (arquivar, só depois da 4.2). A 3.3 (disparo) continua fora desta change.

## 0. Aprovação (Wesley)

- [x] 0.1 **Proposta aprovada por Wesley em 2026-12-17, com as quatro recomendações** (sem disparo na v1, JSON local, painel somente leitura, vencimento opcional). A tarefa 3.3 (disparo) fica fora desta change.

## 1. Backend — armazenamento da lista

- [x] 1.1 Módulo de tarefas (`apps/api/app/services/tasks.py` ou equivalente): modelo da tarefa (id, título, vencimento opcional, concluída, criada_em, concluída_em), leitura/escrita do JSON com escrita atômica (temporário + rename), arquivo ausente = lista vazia, arquivo corrompido preservado com erro em log; testes com arquivo temporário — CRUD, persistência entre instâncias, corrompido não apaga.
- [x] 1.2 Configuração: `TASKS_FILE_PATH` (padrão `apps/api/data/tarefas.json`) e `TASKS_TIMEZONE` (padrão `America/Sao_Paulo`) em `config.py`, documentadas no `.env.example`; `apps/api/data/` no `.gitignore`; testes da configuração (padrões e valores inválidos).

## 2. Backend — ferramentas e tool calling

- [x] 2.1 Ferramentas da lista (`criar_tarefa`, `listar_tarefas`, `concluir_tarefa`, `apagar_tarefa`) com definições para o modelo e execução validada no backend; concluir/apagar por id ou título único (sem diferenciar maiúsculas/acentos), ambiguidade e não encontrado viram erro para o modelo; filtro `hoje`/`pendentes`/`todas` no fuso da lista; testes com relógio falso.
- [x] 2.2 Laço de tool calling no `llm.py`: enviar as definições, executar os pedidos, devolver resultados e repetir até a resposta em texto, com limite de 4 rodadas; erro de ferramenta vira resultado de erro (nunca HTTP 500); data/hora atuais injetadas no contexto a cada chamada; testes com o cliente OpenAI falso — sem ferramenta, uma rodada, várias ferramentas, erro explicado, limite respeitado.
- [x] 2.3 `POST /chat` devolve também `actions` (ferramenta + resumo de cada ação executada), compatível com o frontend atual; `GET /tasks` somente leitura, nas origens CORS já liberadas; testes dos dois contratos.
- [x] 2.4 System prompt atualizado: a assistente sabe que tem a lista, confirma falando o que fez e pede confirmação antes de apagar; exemplo no `.env.example` acompanhando.

## 3. Frontend — painel da lista (aprovado — decisão 3)

- [x] 3.1 Painel somente leitura no console: pendentes com vencimento, concluídas de hoje riscadas, recolhível, sem quebrar o modo Reels 9:16; recarrega ao abrir e quando uma resposta do `/chat` traz `actions`; testes de render e de recarga.
- [x] 3.2 Auditoria de acessibilidade e responsividade com as skills de design (como nas changes de interface anteriores): rótulos, contraste, alvos de toque, `prefers-reduced-motion`, celular vertical sem rolagem horizontal.
- [ ] 3.3 **FORA DESTA CHANGE — disparo do lembrete (decisão 1, fase seguinte se Wesley quiser):** com o app aberto, consulta periódica da lista e fala do lembrete ao vencer, com marca de já avisado no arquivo; testes com relógio falso e síntese falsa.

## 4. Documentação e verificação

- [x] 4.1 `README.md` (comandos da lista, onde o arquivo fica, variáveis novas), `ARCHITECTURE.md` (módulos de tarefas e ferramentas, laço de tool calling) e `openspec/project.md` atualizados; ROADMAP com o item da change e a nota de que automação residencial e calendário externo continuam fora.
- [ ] 4.2 **Verificação no Fedora (Wesley):** por voz e por texto — criar sem vencimento, criar com "amanhã às 14h", ler as tarefas do dia, concluir por título, apagar com confirmação, título ambíguo; reiniciar o backend e conferir que a lista continua; painel atualizando após cada comando. Registrar o que foi visto, sem inventar valores.
- [ ] 4.3 Só depois da verificação: arquivar a change e promover as specs (`lista-tarefas` nova; delta em `conversacao`).

## Verificação parcial em 19/12/2026

No Fedora, com o cliente configurado e armazenamento temporário, o LLM criou uma tarefa sem prazo e outra para amanhã às 14h no fuso local, listou, concluiu por título e aguardou confirmação para excluir. Cada turno reabriu o JSON. A consulta por voz no S24 retornou resposta e atualizou a lista. Falta a sequência completa por voz e a validação do painel pelo usuário.

### Verificação adicional em 19/12/2026

Com TestClient, cliente real do modelo, dados sintéticos e um processo novo a cada turno, uma das duas sequências iniciais manteve a tarefa futura mesmo após o sim. A outra acionou a exclusão. Após esclarecer as instruções de busca e confirmação, a repetição de sete turnos criou duas tarefas, resolveu amanhã às 14h no fuso de São Paulo, consultou o dia, não alterou o título ambíguo, concluiu a tarefa específica, aguardou o sim e só então consultou a lista e apagou a tarefa futura. Um oitavo processo confirmou a persistência da outra tarefa concluída. Nenhum dado da lista pessoal foi usado. A confirmação continua conversacional como definido no design. O resultado não garante a execução em todo turno futuro. Passaram 162 testes com serviços simulados.
