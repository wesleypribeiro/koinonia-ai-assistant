"""Serviço de síntese de fala (Edge TTS, em português brasileiro).

Gera o áudio da resposta e o passa pelo ponto de extensão do pipeline
(``audio_pipeline.process_synthesized_audio``), onde a futura camada
RVC será inserida. A voz é configurável por ambiente (``TTS_VOICE``).
O áudio não é armazenado: é gerado em arquivo temporário, lido e
descartado. A classe de comunicação é injetável para os testes.
"""

import os
import tempfile
from typing import Any

import edge_tts

from app.config import settings
from app.services.audio_pipeline import process_synthesized_audio
from app.services.errors import ProviderError


def synthesize_speech(
    *,
    text: str,
    voice: str | None = None,
    communicate_cls: Any | None = None,
) -> bytes:
    """Gera o áudio MP3 da fala e o devolve após o pipeline."""
    voice = voice or settings.tts_voice
    communicate_cls = communicate_cls or edge_tts.Communicate
    communicate = communicate_cls(text, voice)
    tmp_path = ""
    try:
        with tempfile.NamedTemporaryFile(
            suffix=".mp3", delete=False
        ) as tmp_file:
            tmp_path = tmp_file.name
        communicate.save_sync(tmp_path)
        with open(tmp_path, "rb") as audio_file:
            audio_bytes = audio_file.read()
    except Exception as exc:
        raise ProviderError(
            f"O provedor de síntese de fala falhou: {exc}",
            provider="edge-tts",
        ) from exc
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)
    if not audio_bytes:
        raise ProviderError(
            "O provedor de síntese de fala retornou áudio vazio.",
            provider="edge-tts",
        )
    return process_synthesized_audio(audio_bytes)
