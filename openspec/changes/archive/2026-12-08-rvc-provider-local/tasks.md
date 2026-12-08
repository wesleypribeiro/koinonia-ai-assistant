# Tasks — rvc-provider-local

> Aplicar somente após aprovação desta proposta. Nenhuma tarefa implementa o provedor Colab, a seleção de provedor, a conversão segmentada, a interface JARVIS ou a validação formal de benchmarks.

## 1. Investigação da integração com o Applio

- [x] 1.1 Inspecionar somente por leitura a instalação existente do Applio, identificar o ponto de entrada de inferência RVC reutilizável, suas dependências e seus parâmetros, e registrar a decisão em uma nota na change, e verificar que a nota cita os arquivos e funções encontrados
- [x] 1.2 Definir a interface do provedor de voz no backend, implementada pelo `LocalRVCProvider`, e verificar com teste que o pipeline de áudio aceita um provedor falso atrás dessa interface

## 2. Motor de inferência persistente

- [x] 2.1 Implementar o motor de inferência persistente no lifespan do backend, com o modelo carregado em memória e a inferência fora do loop assíncrono, e verificar que duas conversões seguidas reutilizam o mesmo motor sem novo processo
- [x] 2.2 Implementar o pré-carregamento do modelo configurado na inicialização, com falha explícita que identifica o arquivo ausente quando `.pth` ou `.index` não existe, e verificar iniciando o backend sem o arquivo do modelo
- [x] 2.3 Implementar a decodificação do áudio da síntese para o formato da inferência e a devolução de áudio reproduzível no navegador, e verificar com teste que o áudio convertido é reproduzível

## 3. Provedor local e integração com a síntese

- [x] 3.1 Implementar o `LocalRVCProvider` com validação de parâmetros de conversão e registro da duração de cada conversão, e verificar com testes com mocks do motor, incluindo parâmetro inválido
- [x] 3.2 Ligar o provedor local ao ponto de extensão do pipeline de áudio, mantendo o áudio original quando o provedor está indisponível, e verificar com testes que a síntese sem provedor continua audível e com provedor converte o áudio
- [x] 3.3 Cobrir o provedor e o motor com testes Pytest com mocks do motor de inferência, sem exigir modelo real, Applio ou GPU, e verificar executando a suíte do backend
- [x] 3.4 Verificar de ponta a ponta com o modelo real autorizado e um áudio de teste, e verificar que a resposta é reproduzida com a voz do modelo, registrando a duração observada sem inventar valores

  Verificado em 2026-12-08 no Fedora do Wesley, com o modelo de exemplo `Eric_Cartman_PTBR`:
  - `GET /health`: `rvc.available: true` (modelo pré-carregado; o log mostra `Using HiFi-GAN vocoder`).
  - `POST /synthesize` (texto "Olá, eu sou a Koinonia, sua assistente pessoal."): HTTP 200, cabeçalho `X-Koinonia-RVC: converted`, `audio/wav`, 294444 bytes — duas chamadas: 1ª em 8,27 s e 2ª em 5,87 s (tempos totais, incluindo Edge TTS).
  - Wesley confirmou que o áudio `/tmp/saida.wav` soa com a voz do modelo.
  - O 403 inicial do Edge TTS (`wss://speech.platform.bing.com`) foi resolvido atualizando o `edge-tts` para 7.4.2 no ambiente Python do Applio.

## 4. Documentação e verificação final

- [x] 4.1 Atualizar o `README.md` com as variáveis de ambiente dos modelos, os pré-requisitos para a aplicação e o comportamento de fallback, e verificar seguindo apenas os passos documentados
- [x] 4.2 Registrar as versões instaladas das dependências de inferência e áudio e os parâmetros padrão de conversão, e verificar que os lockfiles e `.env.example` estão atualizados
- [x] 4.3 Executar a sequência completa de verificação (tipos, lint, testes de frontend e backend) e verificar que todos os comandos terminam com sucesso

## Workflow follow-up

- Arquivar a change após a revisão e a aprovação, movendo-a para `openspec/changes/archive/` e promovendo as especificações para `openspec/specs/`.
- Verificar o resultado arquivado antes de iniciar a próxima change.
