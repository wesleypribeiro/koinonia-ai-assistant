"""Configuração do backend a partir de variáveis de ambiente.

Regra de segurança: segredos (chaves de API etc.) vivem somente no
backend e são lidos do ambiente. Nenhuma variável aqui é exposta ao
frontend. A variável obrigatória ``APP_ENV`` é validada na importação
do módulo, para que o serviço falhe de forma explícita — identificando
a variável ausente — em vez de iniciar parcialmente.
"""

import ipaddress
import os
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from dotenv import load_dotenv

from app.services.rvc_params import RVCConversionParams

# O backend lê o ``.env`` de apps/api (ver README.md): sem isso, as
# variáveis documentadas no ``.env.example`` nunca chegavam ao processo
# e o serviço só subia com tudo passado inline no comando. Variáveis já
# presentes no ambiente do terminal têm precedência (override=False) e
# a ausência do arquivo não é erro — o serviço continua falhando de
# forma explícita quando falta uma variável obrigatória.
load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=False)

REQUIRED_ENV_VARS = ("APP_ENV",)
VALID_APP_ENVS = ("development", "test", "production")


def _is_valid_api_host(value: str) -> bool:
    """Valida o ``API_HOST``: ``localhost`` ou um endereço IP válido.

    Aceita IPv4 (``127.0.0.1``, ``0.0.0.0``, IP da rede local) e IPv6.
    Nomes de host genéricos não são aceitos — o backend só precisa
    destes casos e um erro de digitação aqui deixaria o serviço
    inacessível sem explicação.
    """
    if not value or value == "localhost":
        return value == "localhost"
    try:
        ipaddress.ip_address(value)
    except ValueError:
        return False
    return True


class Settings:
    """Configuração imutável carregada do ambiente."""

    def __init__(self) -> None:
        missing = [name for name in REQUIRED_ENV_VARS if not os.environ.get(name)]
        if missing:
            names = ", ".join(missing)
            raise RuntimeError(
                f"Variável(is) de ambiente obrigatória(s) ausente(s): {names}"
            )
        app_env = os.environ["APP_ENV"]
        if app_env not in VALID_APP_ENVS:
            valid = ", ".join(VALID_APP_ENVS)
            raise RuntimeError(
                f"APP_ENV inválido: {app_env!r}. Valores válidos: {valid}"
            )
        self.app_env = app_env
        # Host do backend. O padrão continua 127.0.0.1 (só o próprio
        # computador alcança o backend). Para o Android na mesma Wi-Fi
        # (change versoes-fedora-android, tarefa 4.3), API_HOST=0.0.0.0
        # escuta em todas as interfaces da rede local; também vale um
        # IP da rede local (ex.: 192.168.1.10). Valores inválidos
        # falham na inicialização com erro explícito, como as outras
        # variáveis — nunca exponha a rede por engano nem suba o
        # serviço com um host que o uvicorn rejeitaria depois.
        api_host = os.environ.get("API_HOST", "127.0.0.1")
        if not _is_valid_api_host(api_host):
            raise RuntimeError(
                "API_HOST inválido: "
                f"{api_host!r}. Use 127.0.0.1 (padrão), 0.0.0.0 "
                "(rede local, para o Android na mesma Wi-Fi), "
                "localhost ou um endereço IP válido."
            )
        self.host = api_host
        self.port = int(os.environ.get("API_PORT", "8000"))
        self.log_level = os.environ.get("LOG_LEVEL", "info")
        # OpenAI API (LLM + Whisper): a chave é opcional na inicialização
        # para que o serviço suba sem ela; os endpoints de conversa falham
        # com erro explícito (503) quando ela está ausente.
        self.openai_api_key = os.environ.get("OPENAI_API_KEY") or None
        self.openai_model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
        self.openai_transcribe_model = os.environ.get(
            "OPENAI_TRANSCRIBE_MODEL", "whisper-1"
        )
        self.system_prompt = os.environ.get(
            "SYSTEM_PROMPT",
            "Você é a Lili, uma assistente pessoal de inteligência "
            "artificial da Koinonia Dev. Responda em português brasileiro, "
            "de forma clara, amigável e direta. Você mantém uma lista "
            "local de tarefas do usuário e pode criar, listar, concluir "
            "e apagar tarefas quando ele pedir.",
        )
        # Lista local de tarefas (change lista-local-tarefas): arquivo
        # JSON local, fora do Git — é dado pessoal, sem conta externa.
        # Caminho relativo é resolvido a partir de apps/api (como o
        # .env); o padrão é apps/api/data/tarefas.json.
        tasks_file_path = os.environ.get(
            "TASKS_FILE_PATH", "data/tarefas.json"
        ).strip()
        if not tasks_file_path:
            raise RuntimeError(
                "TASKS_FILE_PATH inválido: caminho vazio. Use um "
                "caminho de arquivo (padrão: data/tarefas.json, "
                "relativo a apps/api)."
            )
        tasks_path = Path(tasks_file_path).expanduser()
        if not tasks_path.is_absolute():
            tasks_path = Path(__file__).resolve().parent.parent / tasks_path
        self.tasks_file_path = tasks_path
        # Fuso da lista: resolve "hoje", "amanhã às 14h" e os
        # vencimentos. Inválido falha na inicialização, como as
        # outras variáveis — nunca interpreta datas no fuso errado
        # em silêncio.
        self.tasks_timezone = os.environ.get(
            "TASKS_TIMEZONE", "America/Sao_Paulo"
        ).strip()
        try:
            self.tasks_tzinfo = ZoneInfo(self.tasks_timezone)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise RuntimeError(
                "TASKS_TIMEZONE inválido: "
                f"{self.tasks_timezone!r}. Use um nome de fuso IANA "
                "(padrão: America/Sao_Paulo)."
            ) from exc
        # Edge TTS (síntese de fala, sem chave de API).
        self.tts_voice = os.environ.get("TTS_VOICE", "pt-BR-FranciscaNeural")
        # Limites documentados da conversa (ver README.md).
        self.max_audio_bytes = int(os.environ.get("MAX_AUDIO_BYTES", "10485760"))
        self.max_history_messages = int(
            os.environ.get("MAX_HISTORY_MESSAGES", "40")
        )
        self.max_chat_message_chars = int(
            os.environ.get("MAX_CHAT_MESSAGE_CHARS", "4000")
        )
        self.max_synthesis_chars = int(
            os.environ.get("MAX_SYNTHESIS_CHARS", "5000")
        )
        # RVC local (Applio): modelos por caminho, fora do repositório.
        # Opcionais: sem eles o backend sobe e o provedor local fica
        # indisponível com erro explícito (a síntese original continua
        # audível). Somente modelos autorizados devem ser configurados.
        self.rvc_model_path = os.environ.get("RVC_MODEL_PATH") or None
        self.rvc_index_path = os.environ.get("RVC_INDEX_PATH") or None
        # Diretório do código-fonte do Applio (o que contém
        # rvc/infer/infer.py) — não é a pasta de dados ~/.config/Applio.
        self.rvc_applio_path = os.environ.get("RVC_APPLIO_PATH") or None
        # Parâmetros padrão de conversão (ver RVCConversionParams).
        try:
            self.rvc_params = RVCConversionParams(
                f0_method=os.environ.get("RVC_F0_METHOD", "rmvpe"),
                pitch_shift=int(os.environ.get("RVC_PITCH_SHIFT", "0")),
                index_rate=float(os.environ.get("RVC_INDEX_RATE", "0.75")),
                rms_mix_rate=float(
                    os.environ.get("RVC_RMS_MIX_RATE", "1")
                ),
                protect=float(os.environ.get("RVC_PROTECT", "0.5")),
                filter_radius=int(
                    os.environ.get("RVC_FILTER_RADIUS", "3")
                ),
            )
            self.rvc_params.validate()
        except ValueError as exc:
            raise RuntimeError(
                f"Configuração RVC inválida: {exc}"
            ) from exc
        # Duração máxima de cada segmento da conversão RVC (ver
        # audio_segments.py): áudios longos são divididos em trechos
        # antes da conversão, para limitar cada chamada ao Applio.
        try:
            self.rvc_segment_seconds = int(
                os.environ.get("RVC_SEGMENT_SECONDS", "10")
            )
        except ValueError as exc:
            raise RuntimeError(
                "Configuração RVC inválida: RVC_SEGMENT_SECONDS deve "
                f"ser um número inteiro: {exc}"
            ) from exc
        if not 1 <= self.rvc_segment_seconds <= 60:
            raise RuntimeError(
                "Configuração RVC inválida: RVC_SEGMENT_SECONDS deve "
                "estar entre 1 e 60."
            )
        # Provedor principal de conversão RVC (change rvc-provider-colab):
        # "rvc-local" (padrão, preserva o comportamento atual) ou
        # "rvc-colab". O outro provedor vira o fallback automático.
        self.rvc_provider = os.environ.get("RVC_PROVIDER", "rvc-local")
        if self.rvc_provider not in ("rvc-local", "rvc-colab"):
            raise RuntimeError(
                "RVC_PROVIDER inválido: "
                f"{self.rvc_provider!r}. Valores válidos: "
                "rvc-local, rvc-colab"
            )
        # Endpoint de inferência no Colab (change rvc-provider-colab):
        # URL completa do endpoint de conversão, informada manualmente
        # a cada sessão do Colab. Sem ela, o provedor Colab fica
        # indisponível com erro explícito e o backend sobe com o local.
        self.rvc_colab_endpoint_url = (
            os.environ.get("RVC_COLAB_ENDPOINT_URL") or None
        )
        # Token Bearer opcional do endpoint (nunca versionado).
        self.rvc_colab_token = os.environ.get("RVC_COLAB_TOKEN") or None
        # Nome do modelo em execução no Colab, só para exibição no
        # /health e na faixa de status (ex.: Eric_Cartman_PTBR).
        self.rvc_colab_model_name = (
            os.environ.get("RVC_COLAB_MODEL_NAME") or None
        )
        # Timeout de cada chamada HTTP ao endpoint do Colab, em
        # segundos (padrão 60, válido de 5 a 300).
        try:
            self.rvc_colab_timeout_seconds = int(
                os.environ.get("RVC_COLAB_TIMEOUT_SECONDS", "60")
            )
        except ValueError as exc:
            raise RuntimeError(
                "Configuração RVC inválida: "
                "RVC_COLAB_TIMEOUT_SECONDS deve ser um número "
                f"inteiro: {exc}"
            ) from exc
        if not 5 <= self.rvc_colab_timeout_seconds <= 300:
            raise RuntimeError(
                "Configuração RVC inválida: "
                "RVC_COLAB_TIMEOUT_SECONDS deve estar entre 5 e 300."
            )


def get_settings() -> Settings:
    """Cria as configurações a partir do ambiente atual."""
    return Settings()


settings = get_settings()
