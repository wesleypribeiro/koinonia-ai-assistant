"""Serviço de transcrição de fala (OpenAI Whisper API, pelo backend).

O áudio gravado no navegador é validado aqui antes de qualquer chamada
ao provedor: formato suportado, tamanho máximo e conteúdo não vazio.
A interface é abstraída — o provedor pode ser trocado sem mudar o
frontend. O ``client`` é injetável para que os testes usem um falso.
"""

import logging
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
    if client is None:
        # O SDK trata falhas transitórias. Nunca repetir a conversa inteira.
        client = _get_openai_client().with_options(max_retries=1, timeout=20.0)
    try:
        response = client.audio.transcriptions.create(
            model=settings.openai_transcribe_model,
            file=(filename or "audio.wav", audio_bytes),
            language="pt",
        )
    except Exception as exc:
        status = getattr(exc, "status_code", None)
        if status in (401, 403):
            reason = "A autorização da transcrição falhou. Verifique a configuração do backend."
        elif status == 429:
            reason = "Limite de transcrição atingido. Aguarde e tente novamente."
        elif status in (400, 413, 415, 422):
            raise ValueError("Áudio recusado. Grave o pedido novamente.") from None
        else:
            reason = "Serviço de transcrição indisponível. Tente novamente."
        logging.getLogger(__name__).warning(
            "Falha de transcrição: tipo=%s status=%s",
            type(exc).__name__, status if isinstance(status, int) else "sem resposta",
        )
        raise ProviderError(reason, provider="whisper") from None
    text = (response.text or "").strip()
    if not text:
        raise ValueError("Não reconheci fala. Aproxime-se do microfone e repita o pedido.")
    return text
