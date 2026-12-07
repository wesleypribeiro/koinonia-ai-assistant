# Proposal — rvc-provider-local

## Why

O núcleo de conversa já fala, mas com a voz genérica do Edge TTS — não com a voz personalizada treinada no Applio. Sem o provedor local, não há voz da Koinonia, e a demonstração do Reels perde o seu elemento mais distintivo.

Esta change cria o `LocalRVCProvider`: ele recebe o áudio da síntese, converte com o modelo RVC exportado do Applio (`.pth` e `.index`) e devolve o áudio convertido, usando um motor de inferência persistente. O provedor funciona independentemente do Colab e não depende de nenhum serviço externo de GPU.

## What Changes

- Implementação do `LocalRVCProvider` atrás da interface de provedor de voz já definida pelo ponto de extensão do pipeline de áudio em `voice-conversation-core`.
- Motor de inferência RVC persistente no processo do backend: modelo pré-carregado em memória, sem iniciar um novo processo Python por conversão.
- Configuração dos modelos por caminho, fora do repositório: somente modelos autorizados, nunca versionados e nunca disponibilizados publicamente.
- Validação de parâmetros de conversão e de arquivos de áudio, com erros explícitos quando o modelo não está configurado, o arquivo é inválido ou a conversão falha.
- Registro da duração de cada conversão, para que a validação de benchmarks tenha dados reais (sem inventar resultados).
- Testes automatizados com mocks do motor de inferência — nenhum teste SHALL exigir o modelo real, a instalação do Applio ou uma GPU.
- Não cria o provedor Colab, a seleção de provedor pela interface, a conversão segmentada, a interface JARVIS ou a validação formal de benchmarks. Essas são changes futuras.

## Capabilities

### New Capabilities

- `provedor-rvc-local`: conversão de áudio com o modelo RVC local, atrás da interface de provedor de voz.
- `motor-rvc-persistente`: ciclo de vida do motor de inferência RVC — pré-carregamento, permanência em memória e reutilização entre conversões.

### Modified Capabilities

- `sintese-fala`: o áudio gerado pela síntese passa a poder ser convertido pelo provedor local antes da reprodução. O comportamento de fallback é preservado: se o provedor local estiver indisponível, a síntese original continua audível e o erro é explícito. Requisito alterado somente nesse ponto; os demais requisitos de `sintese-fala` não mudam.

## Impact

- **Código novo:** provedor local, motor de inferência persistente e configuração de modelos no backend. Nenhuma mudança de contrato no frontend: o áudio convertido chega pelo mesmo caminho da síntese.
- **Dependências novas:** bibliotecas de inferência RVC e processamento de áudio, a definir na investigação da tarefa 1.1 e a fixar na aplicação. Versões registradas no `README.md`.
- **Sistemas afetados:** somente o backend local (CPU, Fedora, conforme os benchmarks existentes). Nenhuma chamada ao Colab ou a serviço externo de GPU.
- **Pré-requisitos para a aplicação:** caminho de leitura da instalação do Applio (somente leitura), caminho dos arquivos `.pth` e `.index` do modelo autorizado e um áudio de teste. Sem eles, a implementação não pode ser verificada de ponta a ponta com o modelo real.
