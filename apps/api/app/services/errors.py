"""Erros de provedores externos (LLM, transcrição, síntese).

As rotas traduzem ``ProviderError`` em HTTP 503 com mensagem explícita,
sem apagar o histórico da conversa no frontend.
"""


class ProviderError(Exception):
    """Um provedor externo falhou ou está indisponível."""

    def __init__(self, message: str, *, provider: str) -> None:
        super().__init__(message)
        self.provider = provider
        self.message = message
