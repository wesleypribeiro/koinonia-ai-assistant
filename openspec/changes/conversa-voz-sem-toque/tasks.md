## 1. Implementação

- [x] 1.1 Testar e implementar detecção de fim de fala e cancelamento sem envio.
- [x] 1.2 Sincronizar serviço Android e escuta, com testes de integração simulados.
- [x] 1.3 Classificar falhas de transcrição, proteger erros da conversa e isolar as credenciais dos testes com mocks.

## 2. Verificação

- [x] 2.1 Validar frontend, backend, documentação e APK.
- [ ] 2.2 Verificar pedido automático no S24 e medir comportamento em segundo plano e com tela bloqueada.

## Resultados de 19/12/2026

- Vitest com 264 testes e Pytest com 161 testes passaram, assim como TypeScript, lint dos arquivos modificados e build do APK debug ARM64. A prova de carregamento de dotenv usa diretório temporário. Nenhuma credencial pessoal é necessária para os testes simulados.
- O Galaxy S24 enviou o pedido sem toque e Wesley confirmou a resposta. Transcrição 4,887 s, conversa 2,793 s, síntese local 49,799 s. Houve carga simultânea de compilação e navegador no Fedora. Não comparar com um benchmark isolado. A consulta atualizou a lista de tarefas. Outra transcrição e outro chat concluíram com 200. O tempo de uma síntese concorrente chegou a 131,783 s, com outros pedidos disputando o motor serializado.
- Serviço de tipo microfone em primeiro plano, notificação concedida e captura em execução. Ao desligar após 3 min 37 s, o serviço desapareceu e o microfone foi liberado. Nova ativação confirmada no Android em Dozing e WebView oculta.
