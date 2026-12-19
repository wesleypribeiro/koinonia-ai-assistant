## 1. Validação após aprovação explícita

- [x] 1.1 No APK atual, salvar o endereço do Fedora pela interface. Conferir destino do GET, origem e persistência após fechar e reabrir sem limpar dados.
- [x] 1.2 Com o usuário, conferir a permissão de rede local nas configurações do S24. Repetir Atualizar e correlacionar WebView, AppOps e Uvicorn. Se o bloqueio persistir, registrar a evidência antes de rever o desenho.

## 2. Interface e testes

- [x] 2.1 Escrever testes Vitest e React Testing Library com armazenamento e fetch simulados para loopback, gravação, releitura, falha, restauração e nova tentativa.
- [x] 2.2 Implementar confirmação de leitura e mensagens de configuração e recuperação no Android. Preservar erros HTTP e testar que Fedora e web não recebem orientação exclusiva do Android.
- [x] 2.3 Atualizar o guia do Android e executar testes frontend, typecheck, lint, Pytest e build do APK debug.

## 3. Aceite

- [x] 3.1 Repetir no S24 com o novo APK. Confirmar GET /health do celular com HTTP 200 no Uvicorn e estado correto na interface após reabrir e atualizar.
- [x] 3.2 Registrar resultados, sem incluir dados privados. Manter a validação de voz da change versoes-fedora-android separada.

## Evidências de 19/12/2026

- APK inicial no Android 17, alvo 36. Após salvar pelo formulário, encerrar o processo e reabrir, a chave local e o rodapé mantiveram a URL do Fedora. Atualizar consultou o destino correto. Não foi reproduzida perda de dados.
- O WebView registrou `ERR_LOCAL_NETWORK_PERMISSION_MISSING` para saúde e tarefas. AppOps mostrou `ACCESS_LOCAL_NETWORK: ignore` no UID e rejeição recente. A lista de permissões menciona a rede local, mas o usuário não encontrou um controle editável. A abertura direta da tela da permissão não exibiu o controle.
- O Uvicorn de diagnóstico roda sem inicialização dos provedores de voz. Os testes de conectividade não validam o RVC.
- Pytest em cópia isolada dos arquivos versionados da API, sem o .env pessoal, passou nos 155 testes. No ambiente de uso, o .env alterou as premissas de três testes de configuração.
- Vitest passou em 260 testes. TypeScript, Prettier e ESLint dos arquivos modificados passaram. O lint completo indicou 356 avisos em arquivos do runtime ONNX e zero erros. APK debug aarch64 gerado e instalado como atualização, preservando o endereço.
- No novo APK, antes da concessão, Atualizar exibiu a orientação de rede e o WebView registrou a mesma recusa. Após a concessão autorizada exclusivamente à Lili, a permissão passou a granted=true e Atualizar retornou HTTP 200. Após encerrar e reabrir, o servidor recebeu GET /health e GET /tasks com 200 e mais um GET /health com 200 pelo botão. A tela exibiu o estado esperado do servidor de diagnóstico, sem modelo carregado. O servidor temporário foi encerrado.
