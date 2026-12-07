# Design — rvc-provider-local

## Context

Ver `proposal.md` — Why. Estado atual: `voice-conversation-core` arquivada, com o ponto de extensão do pipeline de áudio já existente (`app/services/audio_pipeline.py`, que hoje devolve o áudio sem alteração). A fundação proíbe modificar permanentemente a instalação do Applio e versionar modelos, voz e gravações. Benchmarks de referência, com o mesmo modelo RVC e áudio de ~5 s, repetindo o mesmo áudio: local (CPU, 4 threads) — primeira conversão 18,34 s, média aquecida 5,40 s. Esses números são referência histórica, não meta; a validação com entradas diferentes pertence a `benchmark-validation`.

## Goals / Non-Goals

**Goals:**

- A voz personalizada funcionando localmente, sem Colab e sem serviço externo de GPU.
- Conversões rápidas após o aquecimento, porque o modelo já está em memória.
- Falha do RVC visível, sem quebrar a conversa nem apagar o histórico.
- Integração com o Applio somente por leitura, sem modificar a instalação existente.

**Non-Goals:**

- Provedor Colab, seleção de provedor pela interface e conversão segmentada.
- Interface JARVIS, esfera animada e modo tela cheia.
- Validação formal de benchmarks com entradas diferentes.
- Treinamento ou exportação de novos modelos RVC.

## Decisions

### 1. Strategy Pattern: `LocalRVCProvider` implementa a interface de provedor de voz

**Decisão:** o provedor local implementa a mesma interface de conversão de áudio que o ponto de extensão do pipeline já define. O pipeline chama o provedor configurado; o provedor Colab, quando chegar, implementará a mesma interface.

**Racional:** é a arquitetura declarada no contexto e permite trocar o provedor sem mudar o frontend nem o endpoint de síntese.

**Alternativas consideradas:**
- Chamar o RVC diretamente no endpoint de síntese — rejeitado: acopla a síntese ao RVC e impede a troca de provedor.
- Novo endpoint só para conversão — rejeitado nesta change: a conversão é uma etapa do pipeline de áudio, não uma operação exposta ao usuário.

### 2. Motor persistente dentro do processo do backend, executado em thread dedicada

**Decisão:** o motor de inferência vive no processo do FastAPI (criado no lifespan do aplicativo), com o modelo carregado em memória. A inferência, que é síncrona e pesada em CPU, executa fora do loop assíncrono (threadpool), para não bloquear outras requisições.

**Racional:** atende a regra de não iniciar um novo processo por conversão sem a complexidade de IPC de um processo trabalhador separado, e reproduz a otimização já validada nos benchmarks: processo ativo + modelo em memória.

**Alternativas consideradas:**
- Subprocesso por conversão — rejeitado: é exatamente o que os benchmarks mostraram ser lento (primeira conversão 18,34 s) e o que o contexto proíbe.
- Processo trabalhador persistente separado — rejeitado nesta change: adiciona IPC e supervisão de processo sem necessidade demonstrada; fica como alternativa se o motor em processo se mostrar instável.

### 3. Investigação guiada antes da implementação do motor (tarefa 1.1)

**Decisão:** a primeira tarefa é uma investigação somente de leitura na instalação existente do Applio: identificar o ponto de entrada de inferência RVC reutilizável (função/módulo), suas dependências e seus parâmetros, e registrar a decisão em uma nota na change. Somente depois disso o motor é implementado.

**Racional:** o caminho exato de integração com o código do Applio não está documentado no contexto e não pode ser adivinhado sem inspecionar a instalação. A investigação evita implementar contra uma API interna que não existe.

**Alternativas consideradas:**
- Assumir um ponto de entrada específico do Applio — rejeitado: adivinhação que pode invalidar toda a implementação.
- Vendorizar o código de inferência RVC sem olhar o Applio — rejeitado como primeira opção: pode ser necessário como fallback, mas só depois da investigação mostrar que a reutilização por leitura não é viável.

### 4. Modelos configurados por caminho, fora do repositório

**Decisão:** os caminhos dos arquivos `.pth` e `.index` são configurados por variáveis de ambiente e lidos do disco, nunca copiados para o repositório. Somente modelos autorizados são configurados; o backend valida na inicialização que os arquivos existem e são legíveis.

**Racional:** cumpre as regras de segurança do contexto e mantém o repositório livre de arquivos de voz.

**Alternativas consideradas:**
- Versionar o modelo no repositório — rejeitado: proibido pelas diretrizes de segurança.
- Baixar o modelo de uma URL pública — rejeitado: os modelos não podem ser disponibilizados publicamente.

### 5. Pré-carregamento na inicialização, com falha explícita sem modelo

**Decisão:** quando o modelo está configurado, ele é pré-carregado na inicialização do backend. Quando não está configurado ou os arquivos não existem, o backend sobe, mas o provedor local responde indisponível com erro explícito — e a síntese original continua audível.

**Racional:** segue o padrão já usado em `voice-conversation-core` para a chave da OpenAI: o serviço sobe, o provedor específico falha de forma explícita, e a conversa não morre por causa dele.

**Alternativas consideradas:**
- Carregar o modelo somente na primeira conversão — rejeitado: a primeira conversão pagaria o custo de carga em plena demonstração; o pré-carregamento é requisito do contexto.

### 6. Conversão de formato dentro do motor

**Decisão:** o motor recebe o áudio da síntese (MP3), decodifica para o formato que a inferência RVC exige, converte e devolve áudio reproduzível no navegador. A conversão de formato é responsabilidade do motor, não do frontend.

**Racional:** o frontend já recebe áudio reproduzível hoje; mudar o formato que ele recebe quebraria o contrato da síntese.

## Risks / Trade-offs

- **O ponto de entrada do Applio pode não ser reutilizável por importação** → Mitigação: tarefa de investigação 1.1 antes da implementação; fallback documentado é vendorizar o mínimo necessário de inferência RVC ou um trabalhador persistente, sem modificar a instalação do Applio.
- **Inferência em CPU lenta na primeira conversão** → Mitigação: pré-carregamento na inicialização; a primeira conversão em demonstração não deve ser a primeira conversão do processo. Os números de referência (18,34 s / 5,40 s) não são promessa.
- **Modelo em memória aumenta o uso de RAM do backend** → Mitigação: um único modelo carregado por vez; a troca de modelo exige reinício documentado nesta change (troca em quente fica para o futuro, se houver requisito).
- **Parâmetros de conversão (pitch, índice, filtros) com valores inadequados** → Mitigação: parâmetros validados, com padrões documentados e registrados na aplicação; a afinação fina pertence à validação com entradas diferentes.
- **Dependências de inferência RVC conflitarem com as do backend** → Mitigação: versões fixadas e registradas; se houver conflito insolúvel em processo, o fallback é o trabalhador persistente separado.
- **Sem modelo real, a implementação não pode ser verificada de ponta a ponta** → Mitigação: testes com mocks do motor cobrem o comportamento; a verificação com o modelo real é uma tarefa explícita que exige os pré-requisitos listados na proposal.

## Migration Plan

Não há migração de dados. Rollback é desativar o provedor local na configuração: o pipeline volta a devolver o áudio da síntese sem alteração, como em `voice-conversation-core`.

## Open Questions

- **Ponto de entrada exato do Applio e suas dependências:** resolvido pela investigação da tarefa 1.1, antes da implementação do motor.
- **Parâmetros padrão de conversão e formato interno de áudio:** fixar na aplicação e registrar no `README.md`; não mudam specs, design ou tarefas.
- **Limites de simultaneidade:** quantas conversões podem rodar em paralelo em CPU? Definir na aplicação com fila simples se necessário; o comportamento especificado é de uma conversão por vez por padrão.
