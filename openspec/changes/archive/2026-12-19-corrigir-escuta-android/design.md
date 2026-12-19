## Context

O WebView rejeitou o módulo blob com AbortError. RustWebChromeClient solicita MODIFY_AUDIO_SETTINGS junto de RECORD_AUDIO. O APK instalado não declara a primeira. A falha do módulo foi reproduzida isoladamente, a recusa por permissão incompleta é um risco a validar.

## Goals / Non-Goals

Validar o APK aberto, sem alterar CSP, limiar do modelo, serviço de segundo plano ou contratos HTTP.

## Decisions

- Publicar capture.js em public/wake-word, já atendido pela política de rede do service worker. Usar a mesma origem em todas as plataformas.
- Manter getUserMedia e o fluxo nativo do Wry. Declarar a permissão auxiliar no manifesto, sem editar fontes geradas. Distinguir recusa do microfone e falha de módulo.
- Cancelar partidas pendentes ao desligar. Uma tentativa posterior deve poder reutilizar modelos já carregados e recuperar o estado disponível.
- Medir com o APK, o WebView e o log do servidor. O áudio anterior à ativação permanece no dispositivo.

## Risks / Trade-offs

A inicialização é assíncrona. Permissão tardia não pode deixar trilhas abertas. Um teste com áudio sintético não valida a fala do usuário. Reverter exige restaurar a captura anterior e recompilar o APK.
