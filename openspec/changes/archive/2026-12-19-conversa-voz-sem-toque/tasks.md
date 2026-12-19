## 1. Implementação

- [x] 1.1 Testar e implementar detecção de fim de fala e cancelamento sem envio.
- [x] 1.2 Sincronizar serviço Android e escuta, com testes de integração simulados.
- [x] 1.3 Classificar falhas de transcrição, proteger erros da conversa e isolar as credenciais dos testes com mocks.

## 2. Verificação

- [x] 2.1 Validar frontend, backend, documentação e APK.
- [x] 2.2 Verificar pedido automático no S24 e medir comportamento em segundo plano e com tela bloqueada.

## Resultados de 19/12/2026

- Vitest com 264 testes e Pytest com 161 testes passaram, assim como TypeScript, lint dos arquivos modificados e build do APK debug ARM64. A prova de carregamento de dotenv usa diretório temporário. Nenhuma credencial pessoal é necessária para os testes simulados.
- O Galaxy S24 enviou o pedido sem toque e Wesley confirmou a resposta. Transcrição 4,887 s, conversa 2,793 s, síntese local 49,799 s. Houve carga simultânea de compilação e navegador no Fedora. Não comparar com um benchmark isolado. A consulta atualizou a lista de tarefas. Outra transcrição e outro chat concluíram com 200. O tempo de uma síntese concorrente chegou a 131,783 s, com outros pedidos disputando o motor serializado.
- Serviço de tipo microfone em primeiro plano, notificação concedida e captura em execução. Ao desligar após 3 min 37 s, o serviço desapareceu e o microfone foi liberado. Nova ativação confirmada no Android em Dozing e WebView oculta.
- No primeiro APK, Wesley não ouviu a resposta nos 40 s de teste com a tela bloqueada. O WebView registrou uma síntese de 73,632 s com HTTP 200. Em outra tentativa, o processamento da resposta foi retomado ao desbloquear. O serviço continuou ativo. Em 147 s com o aparelho desconectado do carregador, o contador passou de 2.902.240 para 2.890.600 µAh (11,64 mAh no aparelho inteiro, sem atribuir esse consumo apenas à Lili). Novo APK instalado por Wi-Fi para verificar o ajuste de pausa do WebView.
- No segundo teste, a palavra ativou a interface oculta, mas o botão permaneceu em “Gravar áudio” por mais de 90 s e não houve POST de transcrição. A escuta foi desligada e o Android confirmou o fim da captura. O ajuste seguinte reaproveita o fluxo autorizado e mede janelas de áudio no lugar de depender dos ciclos de atualização da página. O Vitest passou nos 25 arquivos (266 testes), seguido da suíte de conversa com o novo teste de integração (24 testes). TypeScript e formatação verificados.
- No APK final, Wesley confirmou que ouviu a resposta com a tela bloqueada sem tocar no aparelho. Android em Dozing, WebView oculta e serviço de microfone ativo. POST de transcrição em 2,316 s, chat em 1,341 s e síntese local em 8,170 s, todos HTTP 200, com empacotamento do Fedora em paralelo. A soma de 11,827 s considera só as três requisições. A escuta pôde ativar novamente ainda em segundo plano. Suíte final de 267 testes web passou.
