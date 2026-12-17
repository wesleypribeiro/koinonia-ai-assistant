# Tasks — lista-local-tarefas

> **Proposta aguardando a aprovação de Wesley (2026-12-17).** Escopo decidido por ele: só uma lista local simples dentro do projeto; calendário externo e automação residencial fora. Quatro decisões em aberto na proposta, com recomendação: (1) disparo falado do lembrete fora da v1; (2) armazenamento em JSON local; (3) painel visual somente leitura no console; (4) vencimento opcional nas tarefas. Nenhum código de implementação antes da aprovação, como exige o SDD — proposta, design e specs foram escritos primeiro.

## 0. Aprovação (Wesley)

- [ ] 0.1 **Proposta aprovada**, com as quatro decisões registradas (disparo do lembrete, JSON vs SQLite, painel visual, vencimento opcional). Se o disparo entrar na v1, a tarefa 3.3 deixa de ser opcional e o desenho dela está no `design.md` (seção 7).

## 1. Backend — armazenamento da lista

- [ ] 1.1 Módulo de tarefas (`apps/api/app/services/tasks.py` ou equivalente): modelo da tarefa (id, título, vencimento opcional, concluída, criada_em, concluída_em), leitura/escrita do JSON com escrita atômica (temporário + rename), arquivo ausente = lista vazia, arquivo corrompido preservado com erro em log; testes com arquivo temporário — CRUD, persistência entre instâncias, corrompido não apaga.
- [ ] 1.2 Configuração: `TASKS_FILE_PATH` (padrão `apps/api/data/tarefas.json`) e `TASKS_TIMEZONE` (padrão `America/Sao_Paulo`) em `config.py`, documentadas no `.env.example`; `apps/api/data/` no `.gitignore`; testes da configuração (padrões e valores inválidos).

## 2. Backend — ferramentas e tool calling

- [ ] 2.1 Ferramentas da lista (`criar_tarefa`, `listar_tarefas`, `concluir_tarefa`, `apagar_tarefa`) com definições para o modelo e execução validada no backend; concluir/apagar por id ou título único (sem diferenciar maiúsculas/acentos), ambiguidade e não encontrado viram erro para o modelo; filtro `hoje`/`pendentes`/`todas` no fuso da lista; testes com relógio falso.
- [ ] 2.2 Laço de tool calling no `llm.py`: enviar as definições, executar os pedidos, devolver resultados e repetir até a resposta em texto, com limite de 4 rodadas; erro de ferramenta vira resultado de erro (nunca HTTP 500); data/hora atuais injetadas no contexto a cada chamada; testes com o cliente OpenAI falso — sem ferramenta, uma rodada, várias ferramentas, erro explicado, limite respeitado.
- [ ] 2.3 `POST /chat` devolve também `actions` (ferramenta + resumo de cada ação executada), compatível com o frontend atual; `GET /tasks` somente leitura, nas origens CORS já liberadas; testes dos dois contratos.
- [ ] 2.4 System prompt atualizado: a assistente sabe que tem a lista, confirma falando o que fez e pede confirmação antes de apagar; exemplo no `.env.example` acompanhando.

## 3. Frontend — painel da lista (se aprovado na decisão 3)

- [ ] 3.1 Painel somente leitura no console: pendentes com vencimento, concluídas de hoje riscadas, recolhível, sem quebrar o modo Reels 9:16; recarrega ao abrir e quando uma resposta do `/chat` traz `actions`; testes de render e de recarga.
- [ ] 3.2 Auditoria de acessibilidade e responsividade com as skills de design (como nas changes de interface anteriores): rótulos, contraste, alvos de toque, `prefers-reduced-motion`, celular vertical sem rolagem horizontal.
- [ ] 3.3 **OPCIONAL — só se o disparo entrar na v1 (decisão 1):** com o app aberto, consulta periódica da lista e fala do lembrete ao vencer, com marca de já avisado no arquivo; testes com relógio falso e síntese falsa.

## 4. Documentação e verificação

- [ ] 4.1 `README.md` (comandos da lista, onde o arquivo fica, variáveis novas), `ARCHITECTURE.md` (módulos de tarefas e ferramentas, laço de tool calling) e `openspec/project.md` atualizados; ROADMAP com o item da change e a nota de que automação residencial e calendário externo continuam fora.
- [ ] 4.2 **Verificação no Fedora (Wesley):** por voz e por texto — criar sem vencimento, criar com "amanhã às 14h", ler as tarefas do dia, concluir por título, apagar com confirmação, título ambíguo; reiniciar o backend e conferir que a lista continua; painel atualizando após cada comando (se aprovado). Registrar o que foi visto, sem inventar valores.
- [ ] 4.3 Só depois da verificação: arquivar a change e promover as specs (`lista-tarefas` nova; delta em `conversacao`).
