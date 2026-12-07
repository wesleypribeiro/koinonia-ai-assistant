"""Serviço de transcrição de fala (OpenAI Whisper API, pelo backend).

O áudio gravado no navegador é validado aqui antes de qualquer chamada
ao provedor: formato suportado, tamanho máximo e conteúdo não vazio.
A interface é abstraída — o provedor pode ser trocado sem mudar o
frontend. O ``client`` é injetável para que os testes usem um falso.
"""

import os
from typing import Any

from app.config import settings
from app.services.errors import ProviderError
from app.services.llm import _get_openai_client

ALLOWED_AUDIO_EXTENSIONS = {".wav", ".mp3", ".webm", ".ogg", ".m4a", ".mp4", ".flac"}


def validate_audio(*, filename: str | None, audio_bytes: bytes) -> None:
    """Valida o arquivo de áudio; levanta ``ValueError`` se inválido."""
    if not audio_bytes:
        raise ValueError("O arquivo de áudio está vazio.")
    if len(audio_bytes) > settings.max_audio_bytes:
        raise ValueError(
            "O arquivo de áudio excede o tamanho máximo de "
            f"{settings.max_audio_bytes} bytes."
        )
    extension = os.path.splitext(filename or "")[1].lower()
    if extension not in ALLOWED_AUDIO_EXTENSIONS:
        supported = ", ".join(sorted(ALLOWED_AUDIO_EXTENSIONS))
        raise ValueError(
            f"Formato de áudio não suportado: {extension or '(sem extensão)'}. "
            f"Formatos suportados: {supported}."
        )


def transcribe_audio(
    *,
    audio_bytes: bytes,
    filename: str | None,
    client: Any | None = None,
) -> str:
    """Transcreve o áudio para texto em português brasileiro."""
    validate_audio(filename=filename, audio_bytes=audio_bytes)
    client = client if client is not None else _get_openai_client()
    try:
        response = client.audio.transcriptions.create(
            model=settings.openai_transcribe_model,
            file=(filename or "audio.wav", audio_bytes),
            language="pt",
        )
    except Exception as exc:
        raise ProviderError(
            f"O provedor de transcrição falhou: {exc}",
            provider="whisper",
        ) from exc
    text = (response.text or "").strip()
    if not text:
        raise ProviderError(
            "O provedor de transcrição retornou texto vazio.",
            provider="whisper",
        )
    return text
