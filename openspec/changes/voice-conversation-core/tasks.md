# Tasks — voice-conversation-core

> Aplicar somente após aprovação desta proposta. Nenhuma tarefa implementa RVC, seleção de provedor, interface JARVIS ou gravação de Reels.

## 1. Backend — conversa com LLM

- [x] 1.1 Criar o serviço de LLM no backend, com a chave da OpenAI API lida somente do ambiente e o modelo definido por variável de ambiente, e verificar que nenhuma chave aparece no frontend ou no repositório
- [x] 1.2 Criar o endpoint de chat que recebe mensagem e histórico e devolve a resposta do LLM, e verificar com uma chamada HTTP real usando mock do provedor
- [x] 1.3 Tornar o system prompt configurável por ambiente, sem mudança no código de conversa, e verificar que a troca do system prompt altera a personalidade da resposta em teste com mock
- [x] 1.4 Cobrir o chat com testes Pytest com mocks do provedor, incluindo o caso de falha do LLM, e verificar executando a suíte do backend

## 2. Backend — transcrição e síntese

- [x] 2.1 Criar o endpoint de transcrição que recebe áudio, valida o arquivo e devolve o texto em português brasileiro, e verificar com uma chamada HTTP real usando mock do provedor
- [x] 2.2 Criar o endpoint de síntese que recebe texto e devolve áudio em português brasileiro, com voz configurável por ambiente, e verificar com uma chamada HTTP real usando mock do provedor
- [x] 2.3 Criar o ponto de extensão explícito do pipeline de áudio no backend, que hoje devolve o áudio sem alteração, e verificar com teste que o áudio passa por ele
- [x] 2.4 Cobrir transcrição e síntese com testes Pytest com mocks, incluindo áudio inválido e falha de cada provedor, e verificar executando a suíte do backend

## 3. Frontend — conversa por texto e voz

- [x] 3.1 Criar a interface de conversa com envio de mensagem de texto, exibição da resposta e histórico da sessão em memória, e verificar com teste de componente que o histórico é exibido e enviado como contexto
- [x] 3.2 Adicionar gravação de áudio no navegador, envio para transcrição e uso da transcrição como mensagem, e verificar com teste que a transcrição aparece como mensagem enviada
- [x] 3.3 Adicionar reprodução do áudio da resposta, com estados visíveis de escuta, processamento e fala, e verificar com teste que o áudio é reproduzido após a resposta
- [x] 3.4 Tratar erros de LLM, transcrição e síntese na interface, sem apagar o histórico, e verificar com testes que cada erro exibe mensagem explícita e mantém a conversa

## 4. Documentação e verificação final

- [x] 4.1 Atualizar o `README.md` com as novas variáveis de ambiente, endpoints e comandos, e verificar seguindo apenas os passos documentados
- [x] 4.2 Registrar as versões instaladas do cliente OpenAI e do `edge-tts` e as variáveis de ambiente adicionadas, e verificar que os lockfiles e `.env.example` estão atualizados
- [x] 4.3 Executar a sequência completa de verificação (tipos, lint, testes de frontend e backend) e verificar que todos os comandos terminam com sucesso

## Workflow follow-up

- Arquivar a change após a revisão e a aprovação, movendo-a para `openspec/changes/archive/` e promovendo as especificações para `openspec/specs/`.
- Verificar o resultado arquivado antes de iniciar a próxima change.
