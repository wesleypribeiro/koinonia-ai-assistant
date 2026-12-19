# conversa-sem-toque Specification

## Purpose
Permitir pedidos por voz sem tocar em Parar gravação e recuperar falhas de forma segura.

## Requirements

### Requirement: Fim do pedido
O app SHALL encerrar apenas a captura ativada pela palavra após a última fala, preservando o modo manual.

#### Scenario: Fala seguida de pausa
- **WHEN** ocorre fala após a ativação e pelo menos 1,3 s de silêncio
- **THEN** a gravação é enviada uma única vez e a resposta segue o fluxo normal

#### Scenario: Sem pedido ou cancelamento
- **WHEN** passam 8 s sem fala ou o usuário desliga a escuta durante a ativação
- **THEN** o app descarta a captura e libera a gravação sem enviar áudio

### Requirement: Serviço da escuta
O app SHALL sincronizar a escuta ativa com o serviço Android.

#### Scenario: Ligar e desligar
- **WHEN** a captura autorizada inicia e depois é desligada
- **THEN** o serviço acompanha a escuta e termina com ela, sem exigir o serviço no navegador

### Requirement: Transcrição segura
O backend SHALL limitar as novas tentativas e não expor erros brutos da API.

#### Scenario: Transcrição vazia
- **WHEN** o provedor não reconhece fala
- **THEN** a interface orienta repetir o pedido e o backend não executa comandos

#### Scenario: Falha externa
- **WHEN** a chamada falha mesmo com a política de no máximo uma repetição
- **THEN** o backend informa uma categoria de erro sem áudio, credenciais ou texto do provedor

### Requirement: Sigilo durante a conversa
O backend SHALL manter os detalhes internos dos serviços de voz e linguagem fora da resposta e isolar os testes das credenciais locais.

#### Scenario: Erro na conversa ou na síntese
- **WHEN** o provedor devolve uma exceção com detalhes privados
- **THEN** a resposta descreve a etapa afetada sem devolver o conteúdo da exceção

#### Scenario: Testes em uma máquina configurada
- **WHEN** o Pytest inicia com o arquivo pessoal .env presente
- **THEN** os testes usam configuração própria sem carregar os segredos locais

### Requirement: Continuidade da escuta autorizada
A versão Android SHALL manter o processamento do WebView durante uma sessão de escuta com serviço de microfone ativo, respeitando as permissões e o ciclo de vida do serviço.

#### Scenario: A tela é bloqueada enquanto a Lili responde
- **WHEN** o serviço de escuta está ativo e o usuário bloqueia a tela
- **THEN** a resposta pendente pode concluir e a detecção volta a aceitar pedidos, sem iniciar outra captura sem consentimento

#### Scenario: Escuta desligada
- **WHEN** o usuário sai da tela sem escuta ativa
- **THEN** o WebView mantém a pausa normal do sistema

#### Scenario: Ativação com o aplicativo oculto
- **WHEN** o detector reconhece a palavra na sessão autorizada com tela bloqueada
- **THEN** a gravação usa uma cópia da trilha já aberta, iniciada após a detecção, sem nova solicitação de microfone
- **AND** as amostras locais orientam a detecção de silêncio mesmo quando os temporizadores da página ficam lentos
- **AND** encerrar o pedido libera a cópia e mantém a trilha de detecção até desligar a escuta
