"""Esquema de requisição do endpoint de síntese de fala."""

from pydantic import BaseModel, Field


class SynthesisRequest(BaseModel):
    """Texto a ser sintetizado em áudio em português brasileiro."""

    text: str = Field(min_length=1, max_length=5000)
