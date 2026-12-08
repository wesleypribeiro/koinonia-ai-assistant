"""Ponto de extensão do pipeline de áudio (síntese → reprodução).

Todo áudio gerado pela síntese de fala passa por aqui antes de ser
devolvido ao frontend. Quando o provedor RVC local está configurado e
disponível, o áudio é convertido com a voz personalizada; quando o
provedor está indisponível, o áudio original da síntese é devolvido sem
alteração, com o motivo explícito em ``rvc_detail`` — a conversa nunca
quebra por causa do RVC.

O status da conversão vai para o frontend no cabeçalho
``X-Koinonia-RVC`` da resposta de ``POST /synthesize`` (ver
``app/routers/synthesize.py``): ``converted``, ``unavailable`` ou
``disabled`` (sem provedor configurado). O motivo explícito da
indisponibilidade está em ``GET /health`` (campo ``rvc.reason``).
"""

import logging
from dataclasses import dataclass

from app.services.errors import ProviderError
from app.services.voice_provider import (
    VoiceProvider,
    get_default_provider,
)

logger = logging.getLogger("koinonia.rvc")

RVC_STATUS_CONVERTED = "converted"
RVC_STATUS_UNAVAILABLE = "unavailable"
RVC_STATUS_DISABLED = "disabled"


@dataclass(frozen=True)
class AudioPipelineResult:
    """Resultado do pipeline de áudio após a (tentativa de) conversão."""

    audio_bytes: bytes
    rvc_status: str
    rvc_detail: str | None = None
    # MP3 original da síntese; WAV quando o RVC converteu.
    media_type: str = "audio/mpeg"
    # Segmentação (ver audio_segments): 1 quando não houve divisão.
    segments: int = 1
    # Duração medida de cada conversão de segmento, em segundos.
    segment_durations_seconds: tuple[float, ...] = ()
    # Duração total medida da conversão (decodificação + inferência).
    total_rvc_seconds: float | None = None


def process_synthesized_audio(
    audio_bytes: bytes,
    provider: VoiceProvider | None = None,
) -> AudioPipelineResult:
    """Aplica o provedor de voz configurado ao áudio sintetizado.

    Sem provedor, ou com o provedor indisponível, devolve o áudio
    original. A falha do provedor é registrada e explicitada, sem
    apagar a conversa.
    """
    provider = provider if provider is not None else get_default_provider()
    if provider is None:
        return AudioPipelineResult(
            audio_bytes,
            RVC_STATUS_DISABLED,
            "Provedor RVC local não configurado.",
        )
    if not provider.is_available:
        return AudioPipelineResult(
            audio_bytes,
            RVC_STATUS_UNAVAILABLE,
            provider.unavailable_reason,
        )
    try:
        result = provider.convert(audio_bytes)
    except ProviderError as exc:
        logger.warning(
            "Conversão RVC falhou; mantendo o áudio original: %s",
            exc.message,
        )
        return AudioPipelineResult(
            audio_bytes, RVC_STATUS_UNAVAILABLE, exc.message
        )
    return AudioPipelineResult(
        result.audio_bytes,
        RVC_STATUS_CONVERTED,
        None,
        result.media_type,
        segments=result.segments,
        segment_durations_seconds=result.segment_durations_seconds,
        total_rvc_seconds=result.duration_seconds,
    )
