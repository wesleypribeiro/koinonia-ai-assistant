# Versões Fedora e Android

## Purpose

Definir as duas versões instaláveis do aplicativo — Fedora (desktop) e Android (celular) — com a mesma conversa e o mesmo avatar da versão web, o endereço do backend configurável por versão e a versão web no navegador intacta.

## ADDED Requirements

### Requirement: Versão Fedora instalável, com bandeja

O sistema SHALL ter uma versão Fedora instalável (`.rpm` e `.AppImage`, gerados pelo Tauri), com ícone, atalho e bandeja do sistema. A versão Fedora SHALL abrir a mesma interface da versão web (console, avatar, histórico, compositor, modo de gravação). Fechar a janela SHALL minimizar para a bandeja quando a escuta está ligada, com menu (abrir, ligar/desligar a escuta, sair).

#### Scenario: App Fedora instalado e aberto

- **WHEN** o `.rpm` (ou o `.AppImage`) é instalado e o app abre
- **THEN** a interface é a mesma da versão web, com o avatar no centro e a conversa funcionando

#### Scenario: App Fedora na bandeja

- **WHEN** a janela é fechada com a escuta ligada
- **THEN** o app continua na bandeja e a escuta continua

#### Scenario: Alternar a escuta pelo menu

- **WHEN** Wesley escolhe ligar ou desligar a escuta na bandeja
- **THEN** o controle da conversa executa a mesma ação do botão e o menu reflete o estado confirmado pelo motor
- **AND** uma falha ao abrir o microfone não deixa o ícone indicando escuta ativa
- **AND** desligar durante um pedido ativado pela palavra cancela a gravação sem envio

### Requirement: Versão Fedora sobe o backend sozinha (objetivo)

A versão Fedora SHALL, como objetivo, iniciar o backend sozinha ao abrir (binário acompanhante: uvicorn com o Python do ambiente do Applio e as variáveis do `.env` de `apps/api`) e desligá-lo ao fechar. Se o acompanhante falhar ou não estiver configurado, o sistema SHALL avisar e continuar funcionando com o backend iniciado manualmente, como hoje — o fluxo manual SHALL NOT ser removido.

#### Scenario: App Fedora abre sem terminal

- **WHEN** o app Fedora abre e o backend não está rodando
- **THEN** o app sobe o backend sozinho e o `/health` responde, sem nenhum terminal aberto

#### Scenario: Acompanhante falha e o manual funciona

- **WHEN** o acompanhante falha ao subir o backend
- **THEN** o app avisa e continua funcionando com o backend iniciado manualmente

### Requirement: Versão Android instalável por APK, com a mesma conversa

O sistema SHALL ter uma versão Android instalável por APK próprio (sem Play Store), gerada pelo Tauri, com a mesma conversa e o mesmo avatar da versão web. A versão Android SHALL caber na tela do celular em formato vertical, sem rolagem horizontal, com botões de tamanho de toque adequado e o modo de gravação do Reels funcionando.

#### Scenario: App Android instalado e aberto

- **WHEN** o APK é instalado e o app abre no celular
- **THEN** a interface é a mesma da versão web, com o avatar no centro e a conversa funcionando

#### Scenario: App Android no celular vertical

- **WHEN** o app é aberto no celular em formato vertical
- **THEN** o avatar, o histórico e o compositor cabem na tela, sem rolagem horizontal

### Requirement: Android alcança o backend por endereço configurável

A versão Android SHALL alcançar o backend do Fedora pelo endereço configurado no app (mesma rede Wi-Fi pelo IP local — decisão aprovada em 2026-12-10: só dentro de casa, sem Tailscale e sem túnel na v1). O endereço SHALL ser editável num campo de configuração do app, sem recompilar. O padrão SHALL continuar `http://localhost:8000` (Fedora). O backend SHALL escutar na rede local quando o caminho for a Wi-Fi (`API_HOST` aceita `0.0.0.0`).

#### Scenario: Android na mesma Wi-Fi

- **WHEN** o celular está na mesma Wi-Fi do Fedora, o backend escuta na rede local e o endereço está configurado no app
- **THEN** a conversa funciona de ponta a ponta no celular (transcrição, LLM, síntese RVC, avatar)

#### Scenario: Endereço do backend trocado sem recompilar

- **WHEN** o endereço do backend muda (IP novo da rede local)
- **THEN** o usuário troca o endereço no campo de configuração do app e a conversa volta a funcionar, sem reinstalar

### Requirement: Serviço em primeiro plano no Android para o "sempre ouvindo"

A versão Android SHALL manter a escuta com o app em segundo plano e a tela bloqueada por serviço em primeiro plano do tipo microfone, com notificação persistente visível ("Ouvindo por 'Lili...'"). Ao desligar a escuta, o sistema SHALL parar o serviço e remover a notificação. O sistema SHALL informar que o serviço consome bateria.

#### Scenario: Escuta em segundo plano no Android

- **WHEN** a escuta está ligada, o app está em segundo plano e a tela está bloqueada
- **THEN** dizer "Lili, ..." ativa a assistente e a notificação persistente está visível

#### Scenario: Escuta desligada para o serviço

- **WHEN** o usuário desliga a escuta
- **THEN** o serviço em primeiro plano para e a notificação some

### Requirement: PWA como complemento instalável

O sistema SHALL ter manifesto PWA e service worker, de modo que o app web seja instalável no Fedora (Chrome/Edge) e no Android, com ícone na tela inicial e cache offline da interface. A escuta na PWA SHALL funcionar somente com o app aberto e visível — com o app fechado, a escuta SHALL estar indisponível (limitação documentada, não defeito).

#### Scenario: App instalado como PWA

- **WHEN** o app é instalado pelo navegador no Fedora ou no Android
- **THEN** ele abre em janela própria, com ícone na tela inicial, e a conversa funciona com o app aberto

### Requirement: Versão web no navegador intacta

A versão web no navegador SHALL continuar funcionando como hoje, com ou sem a escuta ligada, e SHALL NOT mudar de comportamento por causa das versões empacotadas. Com a escuta desligada, a conversa por botão e por texto SHALL funcionar exatamente como antes.

#### Scenario: Web sem regressão

- **WHEN** a versão web abre no navegador do Fedora, com a escuta desligada
- **THEN** a conversa por botão e por texto, o avatar e o modo de gravação funcionam como antes
