## Context

O timer atual descarta até pedidos com fala após oito segundos. O comando set_listening existe no Tauri mas não é chamado pelo frontend. Os 503 anteriores não têm causa comprovada.

## Goals / Non-Goals

Manter o áudio pré-ativação no dispositivo, evitar reenvio de comandos e preservar a gravação manual. Não automatizar Colab, trocar a voz, conceder permissões nem alterar credenciais.

## Decisions

- Usar RMS local a cada 100 ms. Exigir pelo menos duas leituras acima do piso, esperar 1,3 s de silêncio depois de fala e cancelar após 8 s sem fala. Limitar a duração e descartar captura ao desligar. O botão de parada permanece disponível.
- Invocar set_listening após inicialização bem-sucedida, parar na limpeza e avisar se a ponte falhar. Pedir notificações no Android compatível ao ativar o serviço. Não manter serviço órfão após encerramento.
- Limitar a uma repetição pelo SDK de transcrição. Tratar resultado vazio como entrada sem fala, separar erros de autorização, limite e indisponibilidade. Não registrar nem retornar exceções brutas.

## Risks / Trade-offs

O RMS pode confundir ruído e voz. A suspensão da WebView pode impedir a detecção em segundo plano mesmo com serviço ativo. Medir em aparelho, sem inferir precisão ou autonomia a partir de um único teste.

## Teste de bloqueio de tela

Com o serviço e o microfone ativos em Dozing, o servidor terminou a síntese com HTTP 200, mas o WebView oculto não processou a resposta por mais de 45 s. O Wry chama WebView.onPause na pausa da Activity. Preservar o ciclo de vida do Tauri e retomar somente a WebView da Lili quando o serviço autorizado estiver ativo. Não alterar fontes geradas, política de bateria ou tela de bloqueio. Conferir no aparelho se o Android também suspende a renderização por outros meios.

No S24 bloqueado houve detecção, mas o segundo getUserMedia permaneceu pendente antes da gravação. A sondagem de 100 ms executou cerca de uma vez por segundo. Clonar a trilha da sessão autorizada só após a detecção. Calcular RMS em janelas de 100 ms do AudioWorklet, sem armazenar os quadros nem depender do temporizador do WebView. Preservar o timer para motores sem medição e como limite de segurança se cessarem os quadros.
