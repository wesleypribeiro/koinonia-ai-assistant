"""Esquema de resposta do endpoint de transcrição."""

from pydantic import BaseModel


class TranscriptionResponse(BaseModel):
    """Texto transcrito do áudio, em português brasileiro."""

    text: str
    language: str = "pt-BR"
