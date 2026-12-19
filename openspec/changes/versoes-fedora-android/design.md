# Design — versoes-fedora-android

## Context

Ver `proposal.md` — Why. Estado atual: a conversa por voz e texto funciona de ponta a ponta no navegador (transcrição, LLM, síntese RVC segmentada, avatar 3D da Lili com lip-sync por amplitude e modo de gravação do Reels). O avatar está pausado no commit `b007b9a` por decisão do Wesley ("vamos deixar assim por hora"); a verificação 4.1 da `avatar-lili` continua pendente e NÃO faz parte desta change. O aplicativo é web puro: frontend Next.js em `apps/web` (sem manifesto PWA, sem service worker) e backend FastAPI em `apps/api`. A gravação de voz hoje começa por botão ("Gravar áudio"), com `getUserMedia` + `MediaRecorder`, e o áudio vai para o `/transcribe`. O frontend lê o endereço do backend em `NEXT_PUBLIC_API_URL` (padrão `http://localhost:8000`, em `apps/web/lib/config.ts`); o backend escuta só em `127.0.0.1` por padrão (`API_HOST`, em `apps/api/app/config.py`). Não existe escuta contínua nem detecção de palavra de ativação em nenhum lugar do código.

### Pesquisa de opções (2026-12-10)

Fontes consultadas por busca na web. Os fatos de preço e disponibilidade mudam com o tempo — onde a fonte é secundária ou contraditória, está registrado como **a confirmar** e a tarefa correspondente exige a confirmação no site oficial antes de decidir.

**Motores de wake word:**

- **openWakeWord** (github.com/dscripka/openWakeWord, Apache-2.0): detector de palavra de ativação open source. A inferência é um classificador pequeno sobre um extrator de áudio pré-treinado compartilhado: microfone 16 kHz mono → `melspectrogram.onnx` → `embedding_model.onnx` → `<frase>.onnx` → probabilidade → limiar. O modelo da frase tem ~840 KB; os dois extratores são compartilhados por todas as frases. O projeto oficial descreve o treino por áudio sintético: milhares de amostras da frase geradas por TTS (Piper) em várias vozes, velocidades e tons, misturadas com ruído e respostas de impulso de sala (RIR), mais um conjunto grande de negativos (fala e ruído que NÃO é a palavra). O projeto informa treino em menos de uma hora em GPU e suporte a 20+ idiomas, incluindo português (openwakeword.com). **Correção (2026-12-10, aprovada por Wesley): o treinador recomendado (`nibor1896/custom-wakeword-trainer`, README, seções "Key learnings" e "Recipe", dez/2026) mediu que treinar só com sintético dá ~8% de recall na voz real, enquanto gravações reais + aumento de dados dão ~90% de recall e 0% de falsos alarmes — por isso a receita desta change usa 50 gravações da palavra com a voz do Wesley no microfone e no cômodo reais como base, com os sons da casa como negativos e o sintético só como complemento; o download de 16 GB de negativos é pulado com `WW_NO_ACAV=1` (resultado medido como igual, sem a licença CC-BY-NC-SA). No Fedora, instalar o torch de CPU primeiro (`pip install torch --index-url https://download.pytorch.org/whl/cpu`) antes do `requirements.txt`: o torch com CUDA baixa vários GB de pacotes NVIDIA e estourou a cota de disco no Fedora do Wesley em 2026-12-10 (`ERROR: Could not install packages due to an OSError: [Errno 122] Cota da disco excedida`); o treino em CPU funciona, só demora mais. Passos completos (incluindo a limpeza e o fallback) em `apps/web/public/wake-word/README.md`. A inferência roda 100% no dispositivo, sem conta e sem chave. **Limitações honestas:** o notebook oficial de treino (Colab) é relatado como desatualizado desde 2023 por um repositório comunitário de julho de 2026 (github.com/nibor1896/custom-wakeword-trainer), que oferece um treinador local alternativo — ou seja, o caminho de treino precisa ser validado na implementação, não está garantido; e o serviço de treino em nuvem em openwakeword.com é pago (treina e entrega o `.onnx` em menos de uma hora). No navegador, a inferência roda via ONNX Runtime Web (WASM): existem ports comunitários (`openwakeword-wasm-browser`, `openwakeword-js` no npm) que implementam o pipeline de 3 estágios no cliente — nenhum deles é o pacote oficial do projeto, então a integração é trabalho desta change, com teste. **A qualidade com a palavra "Lili" só se confirma testando** com a voz do Wesley e o ruído da casa: palavra curta (2 sílabas) tende a ter mais falsos positivos que uma frase longa.
- **Picovoice Porcupine** (picovoice.ai, SDKs no GitHub e no npm): o motor comercial mais estabelecido. SDKs para Web (WASM, `@picovoice/porcupine-web` 4.0.1, junho de 2026), Python, Android, iOS e Linux. A palavra customizada é gerada no Console: digita a frase, escolhe a plataforma e baixa o modelo `.ppn` em segundos — sem treinar nada. A inferência é 100% on-device, mas o motor exige uma `AccessKey` válida na inicialização (a chave é validada ao criar o motor, mesmo offline). **O ponto sensível é o preço — a confirmar no site oficial antes de qualquer decisão.** Fontes de ago–out/2026 (voicute.com, outspoken.cloud) afirmam que o plano gratuito acabou em 30/06/2026, que as chaves gratuitas pararam de funcionar e que não há plano não-comercial previsto; os planos pagos começam em US$ 6.000/ano (Foundation) e US$ 30.000/ano (Enterprise). Por outro lado, a documentação do npm e dos SDKs (atualizada em junho de 2026) ainda diz que a chave é gratuita. As duas coisas não podem ser verdade ao mesmo tempo para um projeto pessoal — a tarefa 0.1 exigia a confirmação em console.picovoice.ai / picovoice.ai/pricing antes de decidir. **Decisão de 2026-12-10: o Porcupine está FORA** — o Wesley pediu o melhor e gratuito, e o preço informado (US$ 6.000/ano) o descarta; a tarefa 0.1 ficou sem efeito e a confirmação no site oficial não é mais necessária nesta change. **Risco adicional:** a `AccessKey` é uma chave de licença embutida no aplicativo — no frontend ela ficaria visível no pacote entregue, o que conflita com a regra do projeto de segredos só no backend (ver decisão 8).
- **Sherpa-ONNX, keyword spotting** (github.com/k2-fsa/sherpa-onnx, Apache-2.0): runtime open source de fala (reconhecimento, síntese, VAD, detecção de palavra-chave) que roda localmente em Linux, Android, iOS e WebAssembly, com APIs em Python, JavaScript, Kotlin e outras. A detecção de palavra-chave usa um modelo pré-treinado (Zipformer) e **a palavra é informada como texto em tempo de execução — não há treino por frase**. **Limitações honestas:** é detecção por transcrição, não um classificador dedicado à palavra — a precisão para uma palavra curta como "Lili" tende a ser menor (mais falsos positivos e negativos) e o modelo é maior que o do openWakeWord; a cobertura do modelo de palavra-chave para português precisa ser verificada na implementação. É o plano B sem treino: se o treino do openWakeWord provar ser difícil demais, ela detecta "Lili" sem treinar nada.

**Empacotamento:**

- **Tauri 2.x** (tauri.app, Apache-2.0/MIT): shell nativo leve — Rust + webview do sistema (WebKitGTK no Linux, Android System WebView no Android). A linha v2 é estável desde outubro de 2024 e inclui suporte oficial a Android (a linha atual em 2026 é 2.11/2.12). O empacotador gera `.deb`, `.rpm` e `.AppImage` no Linux e `apk`/`aab` no Android; tem ícone de bandeja, notificações e binários acompanhantes (`externalBin` — um binário que o app pode iniciar e gerenciar, como o backend). No Linux exige `webkit2gtk 4.1` (a verificar no Fedora de Wesley). Para o Android exige Android Studio + NDK e assinatura do pacote (para instalar por APK próprio, basta assinar com uma chave local — sem Play Store). **A confirmar na implementação:** o caminho de segundo plano no Android do Tauri (serviço em primeiro plano com microfone) é o ponto menos documentado das fontes consultadas — a tarefa correspondente exige validar se o Tauri expõe isso por plugin oficial ou se exige código Kotlin próprio.
- **Capacitor** (capacitorjs.com, MIT): empacota o app web como aplicativo Android nativo (WebView + ponte nativa). Para segundo plano com microfone existem plugins documentados e ativos: `@capawesome-team/capacitor-android-foreground-service` (serviço em primeiro plano com tipo `Microphone`, notificação persistente, compatível com Capacitor 9) e `@anuradev/capacitor-background-mode` (modo em segundo plano com `FOREGROUND_SERVICE_MICROPHONE` + `RECORD_AUDIO` + permissão de notificação). O Android exige a permissão de serviço em primeiro plano com microfone e uma notificação persistente visível; a bateria é afetada e o sistema pode pedir a isenção de otimização de bateria. Para uso pessoal por APK próprio não há revisão da Play Store; para publicar na Play Store, o uso do microfone em segundo plano exige justificativa e revisão do Google. O Capacitor não resolve o Fedora desktop — seria um segundo shell.
- **PWA** (manifesto + service worker): deixa o app web instalável no Fedora (Chrome/Edge) e no Android, com ícone na tela inicial e cache offline da interface. **Não dá escuta em segundo plano:** o service worker não captura microfone (a API `MediaDevices` só existe no `Window`, não no service worker) e a página escondida é congelada ou descartada pelo navegador — com o app fechado ou a tela bloqueada, não há escuta. Com o app aberto e visível, o microfone funciona normalmente. É um complemento barato, não a solução para o "sempre ouvindo".
- **TWA (Trusted Web Activity)**: o app Android é uma aba do Chrome em tela cheia. Não tem serviço em segundo plano nem código nativo — para este projeto, não entrega nada além da PWA. Descartada.

**Como o Android alcança o backend:**

- **Mesma rede Wi-Fi, pelo IP local do Fedora:** o caminho mais simples em casa. Exige que o backend escute na rede local (hoje só `127.0.0.1`) e que o app aponte para o IP do Fedora. O endereço pode mudar se o roteador trocar o IP — por isso fica num campo de configuração do app, não no código.
- **Túnel com TLS (Cloudflare Tunnel ou ngrok):** funciona fora de casa e dá um endereço com HTTPS. O ngrok já é usado no projeto para o Colab (a URL muda a cada sessão no plano gratuito); o Cloudflare Tunnel dá um endereço fixo e gratuito, mas exige conta e configuração.
- **VPN privada (Tailscale):** o celular e o Fedora entram na mesma rede virtual, com endereço estável e sem expor nada na internet. Exige instalar o Tailscale nos dois aparelhos. **Decisão de 2026-12-10 (decisão 9): na v1, só a mesma Wi-Fi** — Tailscale e túnel ficam como evolução futura, fora do escopo desta change. **Detalhe que decide o formato:** o `getUserMedia` exige contexto seguro — `localhost` é seguro, mas um IP de rede local em HTTP não é. Numa PWA servida por HTTP no IP local, o microfone seria bloqueado; no aplicativo empacotado (Tauri/Capacitor), a webview roda num esquema próprio (`tauri://`, `capacitor://`) que é contexto seguro, então o microfone funciona. É mais um motivo para o aplicativo empacotado ser o caminho, e não só a PWA.

## Goals / Non-Goals

**Goals:**

- Falar "Lili..." seguido do pedido ativa a assistente nas duas versões novas, sem tocar na tela — com a detecção no dispositivo e o pedido seguindo o fluxo de voz que já existe.
- A escuta mostra sempre, em texto, se está ligada, ouvindo ou desligada; desligar é um toque só, e desligada ela não escuta nada.
- A versão Fedora é instalável, aparece na bandeja e abre a mesma interface; como objetivo, sobe o backend sozinha.
- A versão Android é instalável por APK, mostra a mesma conversa e o mesmo avatar, e alcança o backend do Fedora só pela Wi-Fi de casa (a v1 só roda dentro de casa, para gravar o vídeo).
- Nada do que já funciona muda: a versão web no navegador, a conversa, a voz RVC, o avatar e o modo de gravação continuam como estão.
- Nenhuma gravação é salva e nenhum áudio vai para o backend antes da ativação.

**Non-Goals:**

- Publicar na Play Store ou em loja de aplicativos — a distribuição é por APK próprio (Android) e por `.rpm`/`.AppImage` (Fedora).
- Fazer o backend rodar no celular — o RVC/Applio e o Colab continuam no Fedora/Colab; o celular é só cliente.
- Treinar a voz da Lili (modelo RVC) — trabalho futuro, fora desta change; a voz continua a do modelo configurado.
- Comandos de voz além da conversa (abrir aplicativos, automação residencial, lembretes) — a ativação só inicia a conversa que já existe.
- Reconhecimento de quem fala (identificação do locutor) — qualquer voz que diga "Lili" ativa; a distinção de locutor é trabalho futuro, se for pedida.
- Sincronização de histórico entre aparelhos — o histórico continua só na sessão de cada aparelho, como hoje.

## Decisions

### 1. Motor de wake word: openWakeWord (decidida por Wesley em 2026-12-10)

**Decisão:** o motor é o **openWakeWord** (Apache-2.0), com o modelo da frase "Lili" treinado a partir de 50 gravações da palavra com a voz do Wesley no microfone e no cômodo reais, mais os negativos dos sons da casa (vozes sintéticas em pt-BR só como complemento), e entregue como arquivo `.onnx` local. **Correção (2026-12-10, aprovada por Wesley):** a decisão dizia "treinado por áudio sintético em pt-BR" — o treinador recomendado mediu só sintético: ~8% de recall na voz real; gravações reais + aumento de dados: ~90% de recall, 0% de falsos alarmes (README do `nibor1896/custom-wakeword-trainer`, seções "Key learnings" e "Recipe"). O Porcupine está FORA por decisão de Wesley em 2026-12-10 (ele pediu o melhor e gratuito; as fontes indicam US$ 6.000/ano) e a tarefa 0.1 ficou sem efeito; o Sherpa-ONNX fica como plano B sem treino se o treino do openWakeWord provar ser difícil demais.

**Racional:** é o único motor que é grátis para sempre, sem conta, sem chave e sem assinatura, e que roda nos três lugares que o projeto precisa (Python, navegador via WASM, Android). O Porcupine é tecnicamente o mais pronto, mas o preço informado (US$ 6.000/ano) o tira da mesa para um projeto pessoal — decisão do Wesley em 2026-12-10 — e a chave embutida no aplicativo conflitaria com a regra de segredos só no backend. O Sherpa-ONNX não exige treino, mas a precisão para uma palavra curta é provavelmente menor e o modelo é maior. O custo do openWakeWord é o trabalho de treino e validação — trabalho, não dinheiro — e o modelo treinado é um arquivo local, como os outros modelos do projeto.

**Alternativas consideradas:**

- Porcupine — rejeitado por decisão de Wesley em 2026-12-10 (gratuito exigido; preço informado US$ 6.000/ano). Não volta à mesa nesta change.
- Sherpa-ONNX KWS — plano B: sem treino por frase, mas precisão a verificar e modelo maior.
- Detectar a palavra no servidor — rejeitado: enviaria o áudio do ambiente continuamente para o backend, quebrando a privacidade e gastando banda e bateria.

### 2. Empacotamento: Tauri 2.x, um só shell para as duas versões (decidida por Wesley em 2026-12-10)

**Decisão:** as duas versões usam o **Tauri 2.x** como shell: o mesmo aplicativo web (`apps/web`) dentro de um projeto Tauri (`apps/desktop/`), que gera `.rpm` e `.AppImage` no Fedora e `apk`/`aab` no Android. A PWA (manifesto + service worker) entra como complemento barato: deixa o app instalável no navegador desde já. O Capacitor no Android fica como alternativa documentada, não decidida agora.

**Racional:** um só shell para as duas versões significa um só código nativo para manter, um só fluxo de build e a mesma interface nos dois aparelhos. O Tauri é leve (webview do sistema, sem Chromium embutido), gera o `.rpm` nativo do Fedora e o APK do Android, tem bandeja e binário acompanhante — tudo o que as duas versões pedem. O Capacitor resolveria o Android com plugins prontos de segundo plano, mas deixaria o Fedora sem shell (dois projetos para manter) e não mudaria nada no que o Tauri já entrega no desktop. A PWA sozinha não resolve o "sempre ouvindo", então não pode ser a resposta — mas como complemento ela custa quase nada e já deixa o app instalável.

**Alternativas consideradas:**

- Capacitor no Android + Tauri no Fedora — alternativa válida se o caminho Android do Tauri provar ser pesado demais na implementação; a troca é documentada, não decidida agora.
- Só PWA — rejeitado: sem escuta em segundo plano, não entrega o "sempre ouvindo" pedido.
- TWA — rejeitado: é só uma aba do Chrome em tela cheia; não entrega nada além da PWA.
- Electron — rejeitado: embute um Chromium inteiro por aplicativo (~100 MB) e não tem suporte a Android; o Tauri usa a webview do sistema e cobre as duas plataformas.

### 3. Escuta em dois modos; "sempre ouvindo" desde a primeira versão (decidida por Wesley em 2026-12-10)

**Decisão:** a escuta tem dois modos, e os dois são v1. **Modo 1 — "app aberto":** a detecção roda enquanto o aplicativo está aberto e visível (vale para PWA, Tauri e Capacitor); é um marco de verificação (tarefas 5.1/5.3), não uma fase anterior ao modo 2. **Modo 2 — "sempre ouvindo":** a detecção continua com o aplicativo fechado ou em segundo plano (bandeja no Fedora, serviço em primeiro plano com notificação persistente no Android); entra desde o início, sobre a mesma base (tarefas 3.2/3.4 e 4.2 são v1). A proposta recomendava (a) primeiro e (b) depois; o Wesley escolheu (b) já na v1.

**Racional:** o modo 1 valida tudo o que é incerto — o motor, a palavra "Lili", o limiar, o fluxo de ativação — e o modo 2 é a parte "estilo Alexa" do pedido, que custa bateria, exige permissão de microfone em segundo plano e pode ser morta pelo sistema operacional. Fazer os dois desde a v1 não joga nada fora: o motor, a interface de escuta e o fluxo de ativação são os mesmos nos dois modos; só muda onde o motor roda quando o app não está visível. O modo 1 continua sendo o marco de verificação mais simples — se ele falhar, o problema está no motor ou na palavra, não no segundo plano — mas não atrasa o modo 2.

**Alternativas consideradas:**

- (a) primeiro, (b) depois — rejeitada: era a recomendação da proposta, mas o Wesley escolheu o (b) já na v1; o modo 1 continua como marco de verificação, não como etapa anterior.
- Só "app aberto", sem o modo 2 — rejeitado: o pedido do Wesley é explicitamente "assim como é com a Alexa"; o modo 2 é v1 nesta change.

### 4. Detecção no dispositivo; nada é gravado nem enviado antes da ativação

**Decisão:** o microfone fica aberto durante a escuta, mas o áudio é processado em janelas curtas (16 kHz, mono) e descartado em seguida. Nenhuma gravação é salva em disco e nada é enviado ao backend antes da ativação. Só o pedido — o áudio depois da palavra "Lili" — segue o fluxo atual (gravar → `/transcribe` → `/chat` → `/synthesize`). A detecção é pausada enquanto a assistente fala (o estado `speaking`), para a voz dela não reativar a escuta, e enquanto já há uma conversa em andamento.

**Racional:** é a regra de privacidade do projeto aplicada à escuta contínua: o microfone aberto não pode virar gravação. A detecção on-device é o que torna isso possível — o áudio nunca sai do aparelho até o usuário pedir alguma coisa. Pausar durante a fala evita o loop mais bobo do sistema: a assistente dizer o próprio nome ("Lili") e se reativar sozinha.

**Alternativas consideradas:**

- Gravar o ambiente em buffer para enviar o pedido com contexto — rejeitado: o buffer seria uma gravação contínua, contra a regra do projeto; o pedido começa na ativação, sem contexto anterior.
- Manter a detecção ligada durante a fala da assistente — rejeitado: a voz dela (e o nome "Lili" na própria resposta) reativaria a escuta.

### 5. A ativação dispara o fluxo de voz que já existe, sem mudar o backend

**Decisão:** ao detectar "Lili", o aplicativo inicia a mesma gravação por voz que o botão "Gravar áudio" inicia hoje (`getUserMedia` + `MediaRecorder`), com o mesmo fim (silêncio ou o botão de parar) e o mesmo envio para o `/transcribe`. Se nada for dito em ~8 s após a ativação (valor a ajustar no teste), a escuta volta ao estado `ouvindo` sem chamar o backend. O backend não muda: nenhum endpoint novo, nenhum cabeçalho novo, nenhum parâmetro novo. O que muda é só o gatilho — de botão para palavra.

**Racional:** o fluxo de voz já está verificado de ponta a ponta (transcrição, LLM, síntese segmentada, texto sincronizado). Reutilizar o gatilho existente é o menor caminho que preserva tudo o que já foi verificado — a change só adiciona o ouvido, não outro cérebro.

**Alternativas consideradas:**

- Enviar o áudio da ativação junto com o pedido (stream contínuo) — rejeitado: exigiria streaming no backend, que não existe; o fluxo atual é por gravação completa e já funciona.
- Criar um endpoint novo de ativação — rejeitado: a ativação é um evento local do aplicativo; o backend só precisa receber o pedido, como hoje.

### 6. Interface do motor com Strategy, como os provedores RVC

**Decisão:** novo módulo `apps/web/lib/wake-word.ts` com uma interface `WakeWordEngine` (iniciar, parar, ouvir, evento de detecção) e uma implementação por motor (openWakeWord primeiro). O componente `WakeWordListener` consome a interface e não sabe qual motor está por baixo. Trocar de motor (openWakeWord → Sherpa-ONNX) é trocar a implementação, não a interface nem o fluxo de conversa. O Porcupine está fora por decisão de Wesley em 2026-12-10 (decisão 1).

**Racional:** o projeto já usa Strategy para os provedores de voz e o padrão funcionou (o Colab entrou e saiu sem tocar o resto). O motor de wake word é o ponto mais incerto da change — o treino pode falhar, o plano gratuito pode voltar, o Sherpa pode se sair melhor — e a interface desacoplada é o que permite trocar sem reescrever a escuta.

**Alternativas consideradas:**

- Acoplar o openWakeWord direto no componente — rejeitado: trocaria o motor só reescrevendo a escuta; a incerteza do motor pede o desacoplamento.
- Rodar a detecção no backend (Python) e transmitir o áudio — rejeitado: quebra a privacidade (decisão 4) e exige o backend sempre no ar só para escutar.

### 7. Estados de escuta visíveis em texto, com desligamento total

**Decisão:** a interface mostra sempre, em texto, o estado da escuta: "Ouvindo por 'Lili...'" (modo ouvindo), "Ouvindo você..." (ativada, captando o pedido), "Escuta desligada" (inativa) — além do estado da conversa que já existe (`role="status"`). Um botão liga e desliga a escuta; desligada, o microfone é liberado (o `getUserMedia` é parado) e nada é detectado. Com `prefers-reduced-motion`, a escuta funciona igual — o indicador é texto, não animação.

**Racional:** um microfone sempre aberto sem indicador visível é inaceitável — o usuário precisa saber, a cada momento, se está sendo ouvido, e precisa poder desligar com um toque. O indicador em texto segue o padrão de acessibilidade do console (o estado nunca é só animação ou cor).

**Alternativas consideradas:**

- Indicador só por cor ou por ícone — rejeitado: o estado precisa ser legível em texto, como o resto do console.
- Escuta sem botão de desligar (sempre ligada) — rejeitado: o usuário precisa do controle; sem ele, a única forma de parar seria fechar o app.

### 8. Nenhum segredo no aplicativo; o endereço do backend é configuração

**Decisão:** nenhum segredo vai para o aplicativo empacotado: chaves de API continuam só no backend (regra do projeto). O endereço do backend (`NEXT_PUBLIC_API_URL`) é configuração pública por versão (Fedora: `http://localhost:8000`; Android: o IP da rede Wi-Fi de casa — ver decisão 9), editável num campo de configuração do app, sem recompilar. O modelo da palavra (`.onnx` do openWakeWord) é um arquivo local, nunca versionado (`.gitignore`), como o `.glb` e o `.pth`/`.index`. O Porcupine está fora por decisão de Wesley em 2026-12-10 (decisão 1), então não há `AccessKey` de licença nesta change.

**Racional:** o aplicativo empacotado é distribuído (APK, `.rpm`) — tudo o que vai nele pode ser lido por quem o recebe. A regra "segredos só no backend" existe para isso. O endereço do backend não é segredo (é só onde o servidor está), então pode ser configuração editável.

**Alternativas consideradas:**

- Embutir o endereço do backend no código por versão — rejeitado: o IP da rede local muda; recompilar para trocar de endereço é o caminho errado.
- Versionar o modelo da palavra no repositório — rejeitado: segue a regra dos outros modelos do projeto (nada que seja modelo vai para o repo público); o modelo é gerado e entregue como arquivo local.

### 9. O Android alcança o backend só pela Wi-Fi de casa na v1 (decidida por Wesley em 2026-12-10)

**Decisão:** a primeira versão usa **só a mesma rede Wi-Fi, pelo IP local do Fedora** (o backend passa a escutar na rede local — o `API_HOST` aceita `0.0.0.0` — e o app Android aponta para o IP do Fedora). Sem Tailscale e sem túnel na v1: a v1 só roda dentro de casa, para gravar o vídeo, e o uso fora de casa não é requisito desta change. O Tailscale (rede virtual privada, endereço estável, sem expor nada) e o túnel com TLS (Cloudflare Tunnel ou ngrok) ficam como evolução futura documentada, fora do escopo desta change. O endereço é configurável no app (decisão 8). **Limitação honesta:** o Fedora precisa estar ligado e o backend no ar (ou a sessão do Colab ativa) para o Android funcionar — se o Fedora dormir, o celular fica sem cérebro. E o aplicativo empacotado é o que resolve o microfone no Android: a webview é contexto seguro, então o `getUserMedia` funciona; numa PWA servida por HTTP no IP local, seria bloqueado.

**Racional:** a Wi-Fi é o caminho mais simples em casa e não exige conta em nada — e é o único que a v1 precisa, porque o escopo decidido é só dentro de casa, para gravar o vídeo. O Tailscale é o mais seguro e estável fora de casa, sem depender de URL que muda; o túnel é o meio-termo, mas o ngrok gratuito muda a URL a cada sessão (o projeto já vive isso com o Colab) e o Cloudflare Tunnel exige conta e configuração. Os dois ficam para depois, se o uso fora de casa for pedido.

**Alternativas consideradas:**

- Só túnel (ngrok) — rejeitado como caminho da v1: a URL muda a cada sessão no plano gratuito e o Wesley teria que reconfigurar o app toda vez; fica como evolução futura documentada.
- Só Tailscale — rejeitado como caminho da v1: exige instalar e configurar VPN nos dois aparelhos antes do primeiro teste; a Wi-Fi valida o fluxo inteiro sem isso. Fica como evolução futura documentada.
- Expor o backend direto na internet — rejeitado: o backend não tem autenticação e expor a porta seria abrir o LLM e a chave da OpenAI para a internet.

### 10. O app Fedora sobe o backend sozinho como objetivo; manual como fallback aceitável (decidida por Wesley em 2026-12-10)

**Decisão:** o objetivo é o aplicativo Fedora iniciar o backend como binário acompanhante do Tauri (`sidecar`): ao abrir o app, ele sobe o uvicorn com o Python do ambiente do Applio, com as variáveis do `.env` de `apps/api`, e desliga junto ao fechar. Se o acompanhante travar ou não estiver configurado, o app continua funcionando com o backend iniciado manualmente como hoje (dois comandos) — o fallback é o fluxo atual, sem mudança. Decidido por Wesley em 2026-12-10: o acompanhante é objetivo, não obrigação da v1 — sem overengineering, porque o objetivo é só gravar o vídeo e o backend manual é fallback aceitável.

**Racional:** um aplicativo de desktop que exige dois terminais antes de abrir não é um aplicativo — é o fluxo de desenvolvimento. O acompanhante é o que faz a versão Fedora parecer pronta. Mas o backend depende do ambiente do Applio (o Python do venv, o `RVC_APPLIO_PATH`, o `.env`), que é o ponto mais frágil do projeto — se o acompanhante falhar, o usuário precisa do caminho manual funcionando, que já existe e já foi verificado. E como a v1 é só para gravar o vídeo em casa, não vale gastar o esforço da change endurecendo o acompanhante além do objetivo: o manual cobre o que faltar.

**Racional:** um aplicativo de desktop que exige dois terminais antes de abrir não é um aplicativo — é o fluxo de desenvolvimento. O acompanhante é o que faz a versão Fedora parecer pronta. Mas o backend depende do ambiente do Applio (o Python do venv, o `RVC_APPLIO_PATH`, o `.env`), que é o ponto mais frágil do projeto — se o acompanhante falhar, o usuário precisa do caminho manual funcionando, que já existe e já foi verificado.

**Alternativas consideradas:**

- Só manual, sem acompanhante — rejeitado como objetivo: manteria o atrito de hoje na versão que deveria ser a mais simples.
- Embutir o backend no aplicativo (Python dentro do Tauri) — rejeitado: o backend é um serviço FastAPI com o Applio; embutir o interpretador e o ambiente no pacote é outro projeto.
- Serviço do sistema (systemd) no Fedora — alternativa válida, mas fora desta change: exige instalar um unit no sistema do Wesley e foge do escopo do aplicativo; fica como evolução documentada.

### 11. A palavra é só "Lili"; a frase mais longa é o fallback de falsos positivos (ponto de partida decidido por Wesley em 2026-12-10; decisão final no teste)

**Decisão:** a palavra de ativação é **só "Lili"** como ponto de partida, como pedido — "Oi, Lili" não é ponto de partida. Se no teste com a voz do Wesley os falsos positivos forem altos (a palavra é curta e parecida com "ali"), o fallback é uma frase mais longa — "Oi, Lili" ou "Ei, Lili" — retreinada no mesmo motor. A decisão final é no teste, com números (taxa de falsos positivos por hora e de acertos), não agora.

**Racional:** o pedido é "Lili", e trocar a palavra sem testar seria desistir antes de medir. Mas palavra curta tem mais falsos positivos por construção — o plano B precisa existir antes do teste, para o resultado ruim ter para onde ir.

**Alternativas consideradas:**

- Começar direto com "Oi, Lili" — rejeitado: é mais longa e mais segura, mas não é o que o Wesley pediu; o pedido é "Lili" e o teste é quem diz se ela serve.
- Aceitar falsos positivos altos — rejeitado: um assistente que ativa sozinho a cada conversa na sala é pior que um que exige o botão; o limiar e a frase são ajustáveis.

## Arquitetura (resumo)

```
Microfone (aparelho)
  │ 16 kHz mono, janelas curtas, descartadas após o uso
  ▼
WakeWordEngine (on-device)          ← lib/wake-word.ts (Strategy)
  │ openWakeWord (.onnx, WASM/Python) | Sherpa-ONNX (plano B)
  │ evento: "Lili" detectada (com limiar configurável)
  ▼
WakeWordListener (estados)          ← components/WakeWordListener.tsx
  │ ouvindo → ativada → conversando → ouvindo | inativa
  │ detecção pausada em `speaking` e durante a conversa
  ▼
Fluxo de voz existente (SEM MUDAR) ← ChatConversation + /transcribe + /chat + /synthesize
  │ gravar → transcrever → LLM → sintetizar (RVC) → tocar por trechos
  ▼
Backend FastAPI (SEM MUDAR)        ← apps/api (Fedora) ou Colab
```

O que muda no frontend: o módulo de wake word, o componente de escuta e estados, o indicador e o botão de escuta, o campo de endereço do backend, o manifesto PWA e o service worker. O que NÃO muda: o backend (endpoints, cabeçalhos, pipeline de voz), a conversa, o avatar, o modo de gravação e a versão web no navegador.

## Privacidade

- A detecção é on-device: o áudio do ambiente nunca sai do aparelho antes da ativação.
- Nada é gravado: nem o áudio da escuta, nem o da ativação, nem o do pedido — o pedido vai para o `/transcribe` e é descartado, como hoje.
- O indicador de escuta é sempre visível em texto; desligar é um toque e libera o microfone.
- O modelo da palavra é um arquivo local, nunca versionado.
- No Android, o serviço em primeiro plano mostra uma notificação persistente — o sistema avisa que o microfone está em uso.
- Nenhum segredo no aplicativo (decisão 8); o backend continua sendo o único lugar com chaves de API.

### Correção da ativação indevida no Galaxy S24 em 19/12/2026

Wesley confirmou uma detecção indevida com pontuação 0,71 após 67 s de espera. O pedido chegou à transcrição. Manter “Lili” e a extração atual. Exigir quatro pontuações consecutivas de pelo menos 0,90 antes de iniciar a captura do pedido. O atraso mínimo adicional é de 240 ms a partir da primeira pontuação qualificada. A sequência pertence à janela de detecção e é descartada ao pausar. Não salvar áudio. Verificar o custo em chamadas perdidas no S24. Um pico de 0,71 isolado deixa de ser suficiente, mas o log antigo não permite reconstruir as pontuações seguintes.

### Sincronização da bandeja do Fedora

A mudança direta do estado Rust não comandava o motor web. Encaminhar o clique do menu ao botão da janela principal por um identificador fixo, sem dados externos no script. O comando existente set_listening confirma o resultado após a inicialização ou a limpeza. Se a janela não estiver disponível, não simular uma mudança de estado.
