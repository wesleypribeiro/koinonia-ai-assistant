"""Esquemas do endpoint de chat (conversa com o LLM)."""

from typing import Literal

from pydantic import BaseModel, Field

from app.config import settings


class ChatMessage(BaseModel):
    """Uma mensagem do histórico da conversa (sessão, no frontend)."""

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    """Nova mensagem de texto + histórico da sessão como contexto."""

    message: str = Field(min_length=1, max_length=4000)
    history: list[ChatMessage] = Field(
        default_factory=list, max_length=settings.max_history_messages
    )


class ChatResponse(BaseModel):
    """Resposta gerada pelo LLM."""

    reply: str
