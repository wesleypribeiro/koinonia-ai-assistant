"""Configuração do backend a partir de variáveis de ambiente.

Regra de segurança: segredos (chaves de API etc.) vivem somente no
backend e são lidos do ambiente. Nenhuma variável aqui é exposta ao
frontend. A variável obrigatória ``APP_ENV`` é validada na importação
do módulo, para que o serviço falhe de forma explícita — identificando
a variável ausente — em vez de iniciar parcialmente.
"""

import os
from pathlib import Path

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
        self.host = os.environ.get("API_HOST", "127.0.0.1")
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
            "Você é a Koinonia, uma assistente pessoal de inteligência "
            "artificial da Koinonia Dev. Responda em português brasileiro, "
            "de forma clara, amigável e direta.",
        )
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


def get_settings() -> Settings:
    """Cria as configurações a partir do ambiente atual."""
    return Settings()


settings = get_settings()
