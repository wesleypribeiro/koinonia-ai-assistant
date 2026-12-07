"""Configuração do backend a partir de variáveis de ambiente.

Regra de segurança: segredos (chaves de API etc.) vivem somente no
backend e são lidos do ambiente. Nenhuma variável aqui é exposta ao
frontend. A variável obrigatória ``APP_ENV`` é validada na importação
do módulo, para que o serviço falhe de forma explícita — identificando
a variável ausente — em vez de iniciar parcialmente.
"""

import os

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


def get_settings() -> Settings:
    """Cria as configurações a partir do ambiente atual."""
    return Settings()


settings = get_settings()
