## Context

S24 com Android 17, WebView 159 e APK alvo 36. Na origem http://tauri.localhost a chave koinonia.apiUrl estava ausente. O clique gerou ERR_CONNECTION_REFUSED em localhost. Duas consultas diretas ao IP do Fedora falharam com ERR_LOCAL_NETWORK_PERMISSION_MISSING. O AppOps registrou ACCESS_LOCAL_NETWORK em modo ignore no UID e rejeição recente. O teste de controle no Fedora retornou 200 com CORS correto.

## Goals / Non-Goals

Recuperar o acesso e tornar o destino verificável. Sem IP fixo no código, migração de armazenamento, túnel, alteração de permissões via ADB ou mudança de segurança global.

## Decisions

1. Primeiro testar o APK atual. Salvar pelo formulário, observar a URL, reabrir sem limpar dados e comparar a chave. Ausência inicial não prova perda de dados. Se houver perda, registrar origem e momento antes de decidir qualquer migração.
2. Para alvo 36, seguir a [orientação do Android](https://developer.android.com/privacy-and-security/local-network-permission) de manter INTERNET sem solicitar ACCESS_LOCAL_NETWORK. Conferir o controle de rede local disponível no S24 com o usuário. Se indisponível ou ineficaz, registrar a restrição e reavaliar antes de ampliar o escopo.
3. Reutilizar BackendUrlSettings, getApiBaseUrl e ProviderStatus. Restringir dicas ao Android nativo. Conferir a leitura após salvar e distinguir erro de armazenamento de URL inválida. Preservar o padrão configurável e a restauração pelo campo vazio.
4. O fetch expôs apenas TypeError ao JavaScript. Reservar diagnósticos específicos para evidências do sistema. Preservar mensagens de erro HTTP e evitar expor credenciais ou parâmetros da URL.

## Risks / Trade-offs

O controle pode variar conforme o fabricante. O teste real exige consentimento para mudar permissões. Uma resposta 200 valida conectividade, sem avaliar voz ou inferência. Reverter a interface não exige migração de dados.

## Exceção aprovada em 19/12/2026

Como o controle não apareceu, Wesley autorizou conceder somente ACCESS_LOCAL_NETWORK ao pacote dev.koinonia.lili_ai por ADB Wi-Fi no seu S24 e testar a conexão. A exceção vale para este diagnóstico. O app não concede permissões automaticamente.
