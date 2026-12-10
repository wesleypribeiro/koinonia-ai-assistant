# Proposal — versoes-fedora-android

## Why

O aplicativo hoje é web: roda no navegador do Fedora do Wesley, com o backend FastAPI + Applio/RVC no mesmo computador (e o Colab como provedor principal). Para usar a assistente, é preciso abrir o navegador, ir até o `localhost:3000` e apertar o botão "Gravar áudio" — ou digitar. Não há um aplicativo instalado no computador nem no celular, e não há como chamar a assistente só com a voz, como se faz com a Alexa.

O Wesley pediu, em 2026-12-10, duas versões instaláveis e ativação por voz:

> "Gostaria de criar agora uma versão para o meu Fedora e uma versão pro meu Android. E nessas versões, gostaria de quando eu falasse 'Lili...' seguido do que eu queria que ela fizesse, ela fosse ativada, assim como é com a Alexa da Amazon"

O que falta, em ordem de impacto:

1. **Não há versão instalável.** No Fedora, o aplicativo só existe como dois comandos de terminal (backend + frontend) e uma aba do navegador. No Android, não existe de forma nenhuma — abrir o site no navegador do celular exigiria expor o backend na rede e resolver o acesso ao microfone, que o navegador bloqueia fora de contexto seguro.
2. **Não há ativação por voz.** A conversa por voz existe, mas sempre começa por um botão. A assistente não escuta o ambiente esperando ser chamada, então não serve como assistente de casa — é preciso estar na frente da tela.
3. **O backend continua no Fedora/Colab.** Qualquer versão nova — desktop ou celular — é só um cliente: o cérebro (LLM, Edge TTS, RVC/Applio/Colab) continua no Fedora ou no Colab. Se a versão Android não alcançar o backend, ela não funciona. Isso precisa estar resolvido na proposta, não descoberto na implementação.
4. **A palavra "Lili" precisa ser detectada no dispositivo.** Enviar o áudio do ambiente para um servidor só para saber se alguém disse "Lili" quebraria a regra de privacidade do projeto e gastaria banda e bateria à toa. A detecção tem que rodar no aparelho, e só depois da ativação o áudio vai para o backend.

## What Changes

- **Ativação por voz com a palavra "Lili"**: um novo módulo de escuta (`wake word`) roda no dispositivo, com o microfone aberto, e detecta a palavra "Lili" seguida do pedido. Ao detectar, a assistente ativa e dispara o fluxo de conversa por voz que já existe (gravar → transcrever → responder → sintetizar), sem mudar o backend. O áudio anterior à ativação nunca é gravado nem enviado; só o pedido, depois da ativação, vai para o backend.
- **Estados novos na interface**: `ouvindo` (escutando a palavra de ativação) | `ativada` (palavra detectada, captando o pedido) | `conversando` (o fluxo atual: ouvindo, processando, falando) | `inativa` (escuta desligada). A interface mostra sempre, em texto, se está ouvindo — e um botão desliga a escuta por completo.
- **Versão Fedora (desktop)**: o mesmo aplicativo web empacotado como aplicativo de desktop, instalável, com ícone e atalho, rodando na bandeja do sistema e, como objetivo, iniciando o backend local sozinho (sem os dois terminais de hoje). A versão web no navegador continua funcionando como hoje.
- **Versão Android (celular)**: o mesmo aplicativo web empacotado como aplicativo Android, instalável pelo APK, com a mesma conversa e o mesmo avatar, alcançando o backend do Fedora pela rede local, por túnel ou por VPN (ver "Decisões"). A versão web no navegador continua funcionando como hoje.
- **Configuração do endereço do backend por versão**: o frontend já lê `NEXT_PUBLIC_API_URL` (padrão `http://localhost:8000`). Cada versão empacotada leva o seu endereço (Fedora: `localhost`; Android: IP da rede local, túnel ou VPN). Nenhum segredo vai para o aplicativo: chaves de API continuam só no backend.
- **Testes automatizados com mocks para tudo que é novo** — nenhum teste SHALL exigir microfone, alto-falante ou aparelho real. A detecção da palavra com a voz do Wesley, os falsos positivos e o segundo plano só são validados em aparelho real (tarefas de verificação, feitas por Wesley).
- **Documentação atualizada**: o `README.md` passa a descrever as duas versões, como instalar, como a escuta funciona e como o Android alcança o backend; o `ARCHITECTURE.md` é atualizado onde descreve a interface e o empacotamento; o `openspec/project.md` ganha a nota de que o aplicativo mobile deixa de ser escopo excluído (vira esta change).

## Opções avaliadas (resumo)

Pesquisa feita em 2026-12-10 (detalhes e fontes no `design.md`). Os fatos de preço e disponibilidade mudam — o ponto mais sensível é o Porcupine, cujo plano gratuito aparece como encerrado em fontes de 2026 e precisa ser confirmado no site oficial antes de qualquer decisão.

### Motor de wake word (palavra "Lili")

| Opção | O que é | Treino da palavra "Lili" | Custo / licença | Onde roda |
|---|---|---|---|---|
| **A — openWakeWord (RECOMENDADA)** | Detector de palavra de ativação open source (Apache-2.0), modelo ONNX pequeno (~840 KB por frase + extratores compartilhados) | Treino próprio: vozes sintéticas em pt-BR (Piper) como positivos + ruído e fala genérica como negativos; ~1 h em GPU; sem gravações do Wesley | Grátis para sempre; sem conta, sem chave, sem assinatura | Python (backend/app) e no navegador via ONNX Runtime Web (WASM) — existem ports comunitários; a integração é trabalho desta change |
| B — Picovoice Porcupine | Motor comercial de wake word, o mais estabelecido; SDKs para Web (WASM), Python, Android, Linux | O mais fácil: digita a frase no Console e baixa o modelo `.ppn` em segundos, por plataforma | **A confirmar antes de decidir.** Fontes de ago–out/2026 afirmam que o plano gratuito acabou em 30/06/2026 e que as chaves gratuitas pararam de funcionar; os planos pagos começam em US$ 6.000/ano. A documentação do npm ainda diz que a chave é grátis — contradição que só o site oficial resolve | Web (WASM), Python, Android, Linux — o mesmo motor nas três versões |
| C — Sherpa-ONNX (keyword spotting) | Runtime open source (Apache-2.0) de fala, com detecção de palavra-chave por modelo pré-treinado (Zipformer) | **Nenhum treino por frase**: a palavra é informada como texto em tempo de execução | Grátis; sem conta, sem chave | Linux, Android, WebAssembly; Python, JS, Kotlin |
| D — Enviar o áudio para o servidor e detectar lá — REJEITADA | O microfone transmitiria o ambiente continuamente para o backend detectar a palavra | Nenhum | Custo de banda e bateria; quebra a privacidade | Backend |

**Decisão (a confirmar por Wesley): opção A como motor — o openWakeWord.** É o único que é grátis para sempre, sem conta e sem chave, e roda nos três lugares que o projeto precisa (Python, navegador via WASM, Android). O preço é o trabalho de treino: gerar os positivos sintéticos em pt-BR, os negativos, ajustar o limiar e validar com a voz do Wesley e o ruído da casa — e "Lili" é uma palavra curta (2 sílabas), que tende a ter mais falsos positivos que uma frase longa; se os falsos positivos forem altos demais, o fallback é uma frase mais longa ("Oi, Lili" / "Ei, Lili"), a validar no teste. A opção B (Porcupine) só volta à mesa se o plano gratuito for confirmado no site oficial — com o preço informado (US$ 6.000/ano), está fora para um projeto pessoal. A opção C (Sherpa-ONNX) é o plano B sem treino: se o treino do openWakeWord provar ser difícil demais, ela detecta "Lili" sem treinar nada, ao custo de um modelo maior e de uma precisão provavelmente menor (a detecção é por transcrição, não por classificador dedicado — a verificar no teste).

### Empacotamento (as duas versões)

| Opção | O que é | Escuta em segundo plano | Inicia o backend | Esforço |
|---|---|---|---|---|
| **A — Tauri 2.x, um só shell para as duas versões (RECOMENDADA)** | O app web atual dentro de um shell nativo leve (Rust + webview do sistema); gera `.rpm`/`.deb`/`.AppImage` no Linux e `apk`/`aab` no Android | Fedora: sim, com a janela na bandeja e a detecção no lado nativo; Android: sim, com serviço em primeiro plano (a confirmar na implementação — ver design) | Fedora: sim, como binário acompanhante (`sidecar`) — o app sobe o uvicorn com o Python do Applio | Médio: um projeto novo (Rust + webview), duas plataformas no mesmo código; exige Rust e, para o Android, Android Studio + NDK |
| B — Capacitor (Android) + Tauri (Fedora) | Capacitor empacota o app web como app Android nativo; o Fedora continua com o Tauri | Android: sim — existem plugins prontos de serviço em primeiro plano com microfone (`@capawesome-team/capacitor-android-foreground-service`, `@anuradev/capacitor-background-mode`), com notificação persistente | Fedora: sim (Tauri, como na opção A) | Médio-alto: dois shells diferentes para manter (um por versão); o Android fica mais simples que no Tauri, o Fedora igual |
| C — PWA (complemento, não solução) | Manifesto + service worker: o app web vira instalável no Fedora (Chrome/Edge) e no Android, com ícone na tela inicial e cache offline | **Não.** O service worker não captura microfone e a página escondida é congelada ou descartada pelo navegador — com o app fechado ou a tela bloqueada, não há escuta | Não | Baixo: é só o manifesto e o service worker; mas não resolve a ativação por voz com o app fechado |
| D — TWA (Trusted Web Activity) — DESCARTADA | O app Android é uma aba do Chrome em tela cheia | Não — é só uma página web; sem serviço em segundo plano | Não | Baixo, mas não entrega nada além da PWA para este projeto |

**Decisão (a confirmar por Wesley): opção A como empacotamento — o Tauri 2.x para as duas versões**, com a PWA (opção C) como camada barata por cima: o manifesto deixa o app instalável no navegador desde já, e o Tauri dá o aplicativo de verdade (bandeja no Fedora, serviço em primeiro plano no Android, `.rpm`/APK). A opção B (Capacitor no Android) fica como alternativa se o caminho Android do Tauri provar ser pesado demais na implementação — a troca é documentada, não decidida agora.

### Como o Android alcança o backend

O backend continua no Fedora (ou no Colab, quando a sessão está no ar). O celular é só um cliente. Três caminhos, em ordem de simplicidade:

1. **Mesma rede Wi-Fi, pelo IP local do Fedora** — o mais simples em casa. Exige duas mudanças: o backend passa a escutar na rede local (hoje ele só escuta em `127.0.0.1`, o `API_HOST` padrão) e o app Android aponta `NEXT_PUBLIC_API_URL` para o IP do Fedora (ex.: `http://192.168.1.x:8000`). O endereço pode mudar se o roteador trocar o IP — a configuração fica num campo de configuração do app, não no código.
2. **Túnel com TLS (Cloudflare Tunnel ou ngrok)** — funciona fora de casa e dá um endereço estável com HTTPS. O ngrok já é usado no projeto para o Colab (a URL muda a cada sessão no plano gratuito); o Cloudflare Tunnel dá um endereço fixo e gratuito, mas exige conta e configuração.
3. **VPN privada (Tailscale)** — o celular e o Fedora entram na mesma rede virtual, com endereço estável e sem expor nada na internet. É o caminho mais seguro e o mais estável fora de casa; exige instalar o Tailscale nos dois aparelhos.

**Decisão (a confirmar por Wesley): o caminho 1 (mesma Wi-Fi) como o da primeira versão**, com o caminho 3 (Tailscale) como o recomendado para uso fora de casa — e o endereço do backend configurável no app, para trocar sem recompilar. O caminho 2 fica como alternativa documentada.

## Decisões que o Wesley precisa tomar

Antes de qualquer código (a implementação só começa depois da aprovação desta proposta, como exige o SDD):

1. **Escuta em segundo plano — o ponto central.** (a) **Só com o app aberto** — a escuta funciona enquanto o app está na tela (vale para PWA, Tauri e Capacitor); é o caminho mais simples e o primeiro marco. (b) **Sempre ouvindo, estilo Alexa** — a escuta continua com o app fechado ou em segundo plano; só é possível com o app nativo (bandeja no Fedora, serviço em primeiro plano no Android), custa bateria e exige a notificação persistente no Android. **Recomendação: (a) primeiro, (b) depois** — o (a) valida o motor, a palavra e o fluxo inteiro; o (b) é o segundo marco, sobre a mesma base. Se o (b) for requisito da primeira versão, a ordem das tasks muda e o esforço cresce.
2. **Motor de wake word.** openWakeWord (recomendado, grátis, com treino) ou Porcupine (só se o plano gratuito for confirmado no site oficial) ou Sherpa-ONNX (sem treino, precisão a verificar). Ver "Opções avaliadas".
3. **Empacotamento.** Tauri para as duas versões (recomendado, um só shell) ou Capacitor no Android + Tauri no Fedora (dois shells, Android mais simples). A PWA entra como complemento nos dois casos.
4. **Como o Android alcança o backend.** Mesma Wi-Fi (recomendado para a primeira versão), Tailscale (recomendado fora de casa) ou túnel (Cloudflare Tunnel/ngrok). O endereço fica configurável no app.
5. **O app Fedora inicia o backend sozinho?** (a) Sim, como binário acompanhante — um clique e tudo funciona, sem terminal. (b) Não, o Wesley continua subindo o backend como hoje (dois comandos) e o app só abre a interface. **Recomendação: (a) como objetivo, (b) como fallback da primeira versão** — se o acompanhante travar, o app continua funcionando com o backend manual.
6. **A palavra é só "Lili"?** Se os falsos positivos forem altos no teste (palavra curta, parecida com "ali"), o fallback é uma frase mais longa ("Oi, Lili" / "Ei, Lili"). A decisão final é no teste, com a voz do Wesley — não agora.

## Capabilities

### New Capabilities

- `ativacao-por-voz`: detecção da palavra "Lili" no dispositivo (on-device), estados de escuta (`ouvindo` | `ativada` | `conversando` | `inativa`), ativação do fluxo de conversa por voz existente, pausa da detecção enquanto a assistente fala, indicador visível de escuta e desligamento total, sem gravação e sem envio de áudio antes da ativação.
- `versoes-fedora-android`: versão Fedora (desktop, instalável, bandeja, backend acompanhante como objetivo) e versão Android (instalável por APK, mesma conversa e mesmo avatar, backend alcançável por Wi-Fi, túnel ou VPN), com o endereço do backend configurável por versão e a versão web no navegador intacta.

### Modified Capabilities

- `interface-jarvis`: ganha o indicador de escuta ("ouvindo por 'Lili...'" / "escutando" / desligada), o botão de ligar/desligar a escuta e a configuração do endereço do backend; o resto do console não muda.
- `conversacao`: a conversa passa a poder começar pela ativação por voz — o pedido depois da ativação segue o fluxo atual (transcrever → responder → sintetizar); o áudio anterior à ativação nunca é enviado; se nada for dito após a ativação, volta para a escuta sem chamar o backend.
- `seguranca-configuracao`: a regra de não gravar passa a cobrir a escuta contínua (o microfone fica aberto, mas nada é gravado nem enviado antes da ativação); a detecção é on-device; a permissão de microfone é explícita e revogável; nenhum segredo vai para o aplicativo (o endereço do backend é configuração, não segredo).

## Impact

- **Código alterado:** frontend — `apps/web/lib/wake-word.ts` (novo, interface do motor com Strategy, como os provedores RVC), `apps/web/components/WakeWordListener.tsx` (novo, escuta e estados), `apps/web/components/ChatConversation.tsx` (liga a ativação ao fluxo de voz existente), `apps/web/public/manifest.webmanifest` (novo, PWA) e service worker (novo); empacotamento — `apps/desktop/` (novo, projeto Tauri: Fedora `.rpm`/`.AppImage`, bandeja, acompanhante do backend) e `apps/android/` (novo, projeto Tauri para Android — ou Capacitor, se a decisão 3 mudar); backend — `apps/api/app/config.py` (o `API_HOST` passa a aceitar escutar na rede local; sem mudar endpoints nem o pipeline de voz). Testes em `apps/web/lib/wake-word.test.ts` (novo) e nos testes dos componentes; testes de empacotamento (builds gerados, sem aparelho real).
- **Dependências novas:** a definir na implementação, conforme o motor escolhido (openWakeWord: `onnxruntime-web` no navegador e `openwakeword` em Python, ou o motor nativo no lado Rust/Kotlin; Porcupine: `@picovoice/porcupine-web` e/ou o SDK Python; Sherpa-ONNX: o runtime correspondente) e o Tauri (`@tauri-apps/cli`, Rust). Nenhuma dependência nova no backend, além do que o motor pedir se rodar lá.
- **Sistemas afetados:** somente a interface da conversa (escuta e estados) e o empacotamento. Nenhuma mudança de contrato com o backend (endpoints, cabeçalhos e `service` não mudam). O pipeline de voz não muda. A versão web no navegador não muda de comportamento.
- **Pré-requisitos para a aplicação:** a palavra "Lili" treinada (modelo `.onnx` do openWakeWord, gerado por Wesley ou pela implementação, como arquivo local nunca versionado — tarefa 0.2) e, para o Android, o endereço do backend configurado (tarefa 0.3). Sem o modelo da palavra, a escuta fica desligada e o app funciona como hoje (botão e texto).

## Nota sobre aprovação

**Aguardando aprovação de Wesley** — com as seis decisões acima. A proposta, o design, as tasks e os deltas de spec foram escritos antes de qualquer código, como exige o SDD. A implementação só começa depois da aprovação, e as decisões 1–6 definem a ordem das tasks.

## Impacto da não aprovação

Sem esta change, a assistente continua sendo só uma aba do navegador no Fedora, sem versão instalável e sem ativação por voz — e o celular continua sem acesso. Nada do que já funciona é afetado: a conversa, a voz RVC, o avatar e o modo de gravação continuam como estão.
