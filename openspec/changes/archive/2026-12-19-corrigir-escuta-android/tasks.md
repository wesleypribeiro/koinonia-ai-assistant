## 1. Implementação

- [x] 1.1 Testar carregamento local, cancelamento, recusa e retomada com captura simulada.
- [x] 1.2 Publicar o processador local, completar o manifesto e tratar falha e desligamento.
- [x] 1.3 Atualizar documentação e validar testes, tipos, lint e APK debug.

## 2. Verificação no S24

- [x] 2.1 Instalar preservando dados, validar módulo e três modelos e conferir solicitação do microfone.
- [x] 2.2 Com consentimento, verificar ativação por voz, transcrição, resposta e desligamento. Registrar evidência sem gravações.

## Evidências de 19/12/2026

- Os quatro casos novos falharam antes da implementação. Após a correção passaram os 263 testes do frontend. TypeScript e ESLint dos arquivos alterados passaram.
- ONNX Runtime Web com WASM no Fedora, usando os três arquivos da exportação estática e tensores de zeros. Saídas finitas com formas [1,1,5,32], [1,1,1,96] e [1,1], respectivamente. Este teste verifica compatibilidade dos modelos, sem medir reconhecimento da palavra.
- O cliente Wry pede MODIFY_AUDIO_SETTINGS e RECORD_AUDIO juntos e exige que todas sejam concedidas. A primeira faltava no manifesto. O consentimento de microfone continua sob controle do usuário.
- Build debug aarch64 e instalação por atualização no Galaxy S24 bem-sucedidos. Acesso à rede local preservado. O módulo de mesma origem processou um quadro de 128 amostras de sinal sintético não nulo, com saída silenciada, antes de abrir o microfone. CSP preservada.
- Os três arquivos ONNX e o runtime chegaram com HTTP 200. Após ação de Wesley, RECORD_AUDIO estava concedida em primeiro plano. A interface passou de “Ouvindo por Lili” para “Ouvindo você” e iniciou a captura. A primeira sequência real teve HTTP 200 em transcrição (2,676 s), chat (2,089 s) e síntese (22,820 s). Wesley confirmou que ouviu a resposta ao próprio pedido. O intervalo do início do envio da gravação até o fim da transferência da síntese foi de 27,595 s. Não é uma medição do início acústico da fala.
- Nas tentativas seguintes houve duas respostas HTTP 503 em /transcribe, sem causa confirmada, e nova sequência completa com HTTP 200 (1,854 s, 1,109 s e 17,796 s respectivamente). O provedor ativo era RVC local após o Colab responder 404. Ao desligar, o indicador mostrou “Escuta desligada” e o AppOps deixou de registrar RECORD_AUDIO em execução. Não se avaliaram segundo plano nem taxa de falsos positivos.
