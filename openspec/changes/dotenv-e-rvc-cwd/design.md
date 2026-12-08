# Design — dotenv-e-rvc-cwd

## Context

Ver `proposal.md` — Why. Estado atual: `rvc-provider-local` arquivada em 2026-12-08, verificada no Fedora com `rvc.available: true` e `POST /synthesize` retornando `X-Koinonia-RVC: converted` (1ª em 8,27 s, 2ª em 5,87 s). A verificação exigiu dois contornos manuais: variáveis de ambiente passadas inline no comando do uvicorn (porque o `.env` não é lido) e execução a partir da pasta do código do Applio com `--app-dir` (porque o `VoiceConverter` lê `rvc/configs/48000.json` por caminho relativo). A fundação proíbe modificar permanentemente a instalação do Applio e versionar modelos, voz e gravações.

## Goals / Non-Goals

**Goals:**

- O fluxo documentado no `README.md` funcionar como escrito: subir o backend a partir de `apps/api` com o `.env` preenchido.
- O provedor RVC carregar a partir de qualquer diretório de trabalho, sem `cd` para a pasta do Applio e sem `--app-dir`.
- Nenhuma mudança de comportamento quando o `.env` não existe ou quando as variáveis já estão no ambiente do terminal.
- Falha explícita preservada quando falta uma variável obrigatória.

**Non-Goals:**

- Provedor Colab, seleção de provedor pela interface e conversão segmentada.
- Interface JARVIS, esfera animada e modo tela cheia.
- Validação formal de benchmarks com entradas diferentes.
- Treinamento ou exportação de novos modelos RVC.
- Qualquer modificação na instalação do Applio (código, dados ou ambiente Python dele).

## Decisions

### 1. `load_dotenv` no `config.py`, com `override=False` e caminho ancorado em `apps/api/.env`

**Decisão:** na importação do módulo de configuração, antes da validação das variáveis obrigatórias, o backend chama `load_dotenv(apps/api/.env, override=False)`, com o caminho resolvido a partir da localização do próprio arquivo (`Path(__file__)`), não do diretório de trabalho.

**Racional:** é a biblioteca que o projeto já depende (`python-dotenv` 1.2.4) e o comportamento que o `README.md` já documenta. `override=False` preserva a precedência do ambiente do terminal — o que já funciona hoje continua funcionando — e a ausência do arquivo não é erro, então ambientes sem `.env` (como testes) não mudam de comportamento.

**Alternativas consideradas:**
- Carregar o `.env` no `main.py` em vez de no `config.py` — rejeitado: a validação das variáveis acontece na importação do `config.py`, antes de qualquer código do `main.py`; carregar depois seria tarde demais.
- Usar `--env-file` do uvicorn — rejeitado: amarra o comportamento ao servidor de desenvolvimento e não cobre outras formas de executar o backend.
- Manter só as variáveis inline — rejeitado: é o contorno atual e o motivo desta change; o fluxo documentado continuaria quebrado.

### 2. Troca temporária de diretório no adaptador, via context manager, na instanciação, no pré-carregamento e na conversão

**Decisão:** o `ApplioInferenceBackend` ganha o context manager `_in_applio_directory()`: ele registra o diretório atual, troca para o `RVC_APPLIO_PATH`, executa a operação e restaura o diretório anterior em `finally`. Ele envolve os três pontos em que o código do Applio pode ler caminhos relativos: a instanciação do `VoiceConverter`, o pré-carregamento do modelo (`get_vc`) e cada `convert_audio`.

**Racional:** a causa raiz é do código do Applio (leitura relativa de `rvc/configs/48000.json`), não do nosso backend — e a instalação do Applio não pode ser modificada. Trocar o diretório só durante as chamadas ao Applio resolve sem tocar nele e sem exigir nada de quem executa o backend. A restauração em `finally` garante que o processo nunca fica "preso" no diretório do Applio, mesmo se a operação falhar.

**Alternativas consideradas:**
- Rodar o backend a partir da pasta do Applio — rejeitado: é o contorno atual; além de frágil, o diretório de trabalho entra primeiro no `sys.path` e algo chamado `app` na pasta do Applio sombreia o pacote `app` do backend (falha vista no Fedora: `Could not import module "app.main"`).
- Criar um link simbólico `rvc/` dentro de `apps/api` — rejeitado: polui o repositório com um atalho para fora dele e só cobre um dos arquivos relativos que o Applio pode ler.
- Copiar o `rvc/configs/48000.json` para o backend — rejeitado: duplica um arquivo interno do Applio e pode divergir da versão instalada.

### 3. A troca de diretório é global ao processo; quem chama precisa serializar

**Decisão:** a serialização continua sendo responsabilidade do motor (`PersistentRVCEngine`), que já serializa carga e conversão com um lock. O adaptador não cria lock próprio.

**Racional:** o motor já garante que duas conversões não concorrem; adicionar outro lock no adaptador seria redundância sem necessidade demonstrada.

**Alternativas consideradas:**
- Lock próprio no adaptador — rejeitado: duplicaria a garantia que o motor já dá; se o motor um dia deixar de serializar, o lock passa a ser necessário e deve ser tratado lá.

### 4. Testes com mocks, sem Applio real

**Decisão:** o teste do `.env` executa a importação do `config.py` em subprocesso com o ambiente limpo e um `.env` temporário; o teste do diretório usa um `VoiceConverter` falso que registra o diretório de trabalho na instanciação e na conversão e prova a restauração. Nenhum teste exige o modelo real, a instalação do Applio ou uma GPU.

**Racional:** segue o padrão de testes já usado na `rvc-provider-local` e mantém a suíte executável nesta VM.

## Risks / Trade-offs

- **A troca de diretório é global ao processo** → Mitigação: uso restrito aos três pontos de chamada ao Applio, restauração em `finally` e serialização já garantida pelo motor; teste prova a restauração após instanciação e conversão, inclusive quando a operação falha.
- **O `.env` passa a ser lido silenciosamente** → Mitigação: `override=False` preserva o ambiente do terminal; o arquivo continua ignorado pelo Git (`.gitignore` já o cobre) e o `.env.example` segue sem valores reais.
- **O Applio pode ler outros caminhos relativos em versões futuras** → Mitigação: os três pontos envolvidos cobrem todas as chamadas atuais ao `VoiceConverter`; se uma versão futura do Applio ler outro arquivo relativo fora dessas chamadas, o `/health` voltará a responder indisponível com erro explícito, como hoje.
- **O rascunho existente pode divergir da especificação aprovada** → Mitigação: a tarefa 1.1 revisa o rascunho contra esta especificação antes de qualquer commit; divergências são ajustadas ou o rascunho é descartado.

## Migration Plan

Não há migração de dados. Rollback é reverter os dois commits desta change: o backend volta a exigir as variáveis inline e a execução a partir da pasta do Applio com `--app-dir`, como na verificação de 2026-12-08.

## Open Questions

- Nenhuma. Os dois comportamentos foram observados na verificação real no Fedora e isolados durante o diagnóstico; a re-verificação no Fedora após o `git pull` confirma o fluxo simples.
