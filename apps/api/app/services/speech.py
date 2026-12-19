"""Serviço de síntese de fala (Edge TTS, em português brasileiro).

Gera o áudio da resposta e o passa pelo ponto de extensão do pipeline
(``audio_pipeline.process_synthesized_audio``), onde a camada RVC
converte o áudio com a voz personalizada quando o provedor local está
disponível — sem mudar o contrato do endpoint. O áudio não é
armazenado: é gerado em arquivo temporário, lido e descartado. A classe
de comunicação é injetável para os testes.
"""

import os
import tempfile
from dataclasses import dataclass
from typing import Any

import edge_tts

from app.config import settings
from app.services.audio_pipeline import process_synthesized_audio
from app.services.errors import ProviderError


@dataclass(frozen=True)
class SynthesisResult:
    """Áudio da síntese após o pipeline, com o status do RVC."""

    audio_bytes: bytes
    # "converted" | "unavailable" | "disabled" (ver audio_pipeline).
    rvc_status: str
    rvc_detail: str | None = None
    # "audio/mpeg" (síntese original) ou "audio/wav" (RVC).
    media_type: str = "audio/mpeg"
    # Segmentação da conversão (ver audio_pipeline).
    segments: int = 1
    segment_durations_seconds: tuple[float, ...] = ()
    total_rvc_seconds: float | None = None


def synthesize_speech(
    *,
    text: str,
    voice: str | None = None,
    communicate_cls: Any | None = None,
) -> SynthesisResult:
    """Gera o áudio da fala e o devolve após o pipeline (com RVC)."""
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
    except Exception:
        raise ProviderError(
            "O provedor de síntese de fala falhou. Tente novamente.",
            provider="edge-tts",
        ) from None
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)
    if not audio_bytes:
        raise ProviderError(
            "O provedor de síntese de fala retornou áudio vazio.",
            provider="edge-tts",
        )
    pipeline_result = process_synthesized_audio(audio_bytes)
    return SynthesisResult(
        audio_bytes=pipeline_result.audio_bytes,
        rvc_status=pipeline_result.rvc_status,
        rvc_detail=pipeline_result.rvc_detail,
        media_type=pipeline_result.media_type,
        segments=pipeline_result.segments,
        segment_durations_seconds=pipeline_result.segment_durations_seconds,
        total_rvc_seconds=pipeline_result.total_rvc_seconds,
    )
