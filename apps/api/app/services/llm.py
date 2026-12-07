"""Serviço de conversa com o LLM (OpenAI API).

O backend é sem estado: o histórico da sessão vive no frontend e chega
em cada requisição. A chave da OpenAI API é lida somente do ambiente
(``app.config``) e nunca atravessa o frontend. O ``client`` é injetável
para que os testes usem um falso sem chamar a API de verdade.
"""

from typing import Any

from app.config import settings
from app.schemas.chat import ChatMessage
from app.services.errors import ProviderError


def _get_openai_client() -> Any:
    """Cria o cliente OpenAI, ou falha explicitamente sem a chave."""
    if not settings.openai_api_key:
        raise ProviderError(
            "OPENAI_API_KEY não configurada no backend.",
            provider="openai",
        )
    from openai import OpenAI

    return OpenAI(api_key=settings.openai_api_key)


def generate_reply(
    *,
    history: list[ChatMessage],
    message: str,
    client: Any | None = None,
) -> str:
    """Gera a resposta do LLM para a mensagem, com o histórico de contexto.

    O system prompt configurável (``SYSTEM_PROMPT``) é aplicado a todas
    as chamadas. Levanta ``ProviderError`` quando o provedor falha ou a
    resposta vem vazia.
    """
    client = client if client is not None else _get_openai_client()
    messages: list[dict[str, str]] = [
        {"role": "system", "content": settings.system_prompt},
        *[{"role": item.role, "content": item.content} for item in history],
        {"role": "user", "content": message},
    ]
    try:
        response = client.chat.completions.create(
            model=settings.openai_model,
            messages=messages,
        )
    except Exception as exc:
        raise ProviderError(
            f"O provedor de linguagem falhou: {exc}",
            provider="openai",
        ) from exc
    reply = response.choices[0].message.content
    if not reply or not reply.strip():
        raise ProviderError(
            "O provedor de linguagem retornou uma resposta vazia.",
            provider="openai",
        )
    return reply.strip()
