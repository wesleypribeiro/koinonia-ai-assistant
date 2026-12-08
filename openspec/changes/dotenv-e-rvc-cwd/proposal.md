# Proposal — dotenv-e-rvc-cwd

## Why

A verificação de ponta a ponta da `rvc-provider-local` no Fedora (2026-12-08) passou, mas expôs duas falhas no fluxo documentado do backend — ambas contornadas na hora com comandos manuais, nenhuma resolvida no código:

1. **O `.env` não é lido.** O `README.md` manda copiar `apps/api/.env.example` para `apps/api/.env`, mas o `config.py` lê somente `os.environ` e nunca carrega o arquivo. O primeiro erro da verificação foi `RuntimeError: Variável(is) de ambiente obrigatória(s) ausente(s): APP_ENV`, mesmo com o `.env` criado. O contorno foi passar todas as variáveis inline no comando do uvicorn.
2. **O `VoiceConverter` do Applio lê configuração por caminho relativo.** A instanciação falhava com `No such file or directory: 'rvc/configs/48000.json'` quando o backend rodava a partir de `apps/api`, e o `/health` respondia `rvc.available: false`. O contorno foi rodar o uvicorn a partir da pasta do código do Applio com `--app-dir` — o que, por sua vez, quebrou a importação do pacote `app` até o `--app-dir` ser usado.

Sem estas correções, o fluxo documentado (subir o backend a partir de `apps/api` com o `.env` preenchido) não funciona: todo teste no Fedora exige o comando gigante de variáveis inline e o malabarismo de diretório. Esta change corrige as duas causas raiz no backend, sem tocar na instalação do Applio e sem mudar nenhum contrato.

## What Changes

- O backend passa a ler o `.env` de `apps/api` na inicialização, com `load_dotenv` e `override=False`: variáveis já presentes no ambiente do terminal continuam tendo precedência, e a ausência do arquivo não é erro — o serviço continua falhando de forma explícita quando falta uma variável obrigatória.
- O adaptador do Applio passa a trocar temporariamente o diretório de trabalho para o `RVC_APPLIO_PATH` ao instanciar o `VoiceConverter`, ao pré-carregar o modelo (`get_vc`) e a cada `convert_audio`, restaurando o diretório anterior sempre, mesmo se a operação falhar.
- Testes automatizados cobrindo os dois comportamentos, com mocks — nenhum teste SHALL exigir o modelo real, a instalação do Applio ou uma GPU.
- Documentação atualizada: o `README.md` passa a descrever o fluxo simples de execução no Fedora (a partir de `apps/api`, com o `.env`).
- Não muda nenhum endpoint, nenhum contrato com o frontend e nenhuma dependência nova (`python-dotenv` já é dependência do projeto).

## Capabilities

### Modified Capabilities

- `seguranca-configuracao`: o backend passa a carregar as variáveis do `.env` de `apps/api` na inicialização, mantendo a falha explícita quando falta uma variável obrigatória e a precedência do ambiente do terminal. Requisito adicionado somente nesse ponto; os demais requisitos de `seguranca-configuracao` não mudam.
- `motor-rvc-persistente`: o adaptador passa a executar a instanciação, o pré-carregamento e a conversão do Applio a partir do diretório do código do Applio, restaurando o diretório anterior em seguida. Requisito adicionado somente nesse ponto; os demais requisitos de `motor-rvc-persistente` não mudam.

## Impact

- **Código alterado:** `apps/api/app/config.py` (leitura do `.env`) e `apps/api/app/services/rvc_engine.py` (troca temporária de diretório), com testes em `apps/api/tests/test_config.py` e `apps/api/tests/test_rvc.py`. Nenhuma mudança de contrato no frontend.
- **Dependências novas:** nenhuma. O `python-dotenv` 1.2.4 já é dependência do projeto.
- **Sistemas afetados:** somente o backend local. Nenhuma chamada ao Colab ou a serviço externo de GPU.
- **Pré-requisitos para a aplicação:** nenhum insumo novo — a verificação usa o mesmo modelo de exemplo e o mesmo backend já testado no Fedora.

## Nota sobre o rascunho existente

Durante o diagnóstico no Fedora, as duas correções foram escritas como rascunho para isolar as causas e já estão na árvore de trabalho, não commitadas (`config.py`, `rvc_engine.py`, `test_config.py`, `test_rvc.py`, +116/−10). Este rascunho NÃO está aprovado: a tarefa 1.1 desta change é revisá-lo contra a especificação aprovada aqui, ajustá-lo se necessário e só então commitá-lo. Nada é commitado antes da aprovação desta proposta.

## Impacto da não aprovação

Sem esta change, o fluxo documentado continua quebrado: cada execução no Fedora exige as variáveis inline no comando e o uvicorn rodando a partir da pasta do Applio com `--app-dir`. As duas correções continuam apenas como rascunho não commitado na árvore de trabalho.
