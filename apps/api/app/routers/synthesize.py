"""Rota de síntese de fala (Edge TTS, em português brasileiro).

Devolve o áudio da resposta; quando o provedor RVC local está
disponível, o áudio já vem convertido com a voz personalizada (WAV).
O cabeçalho ``X-Koinonia-RVC`` informa o que aconteceu com o áudio:
``converted`` (voz personalizada), ``unavailable`` (provedor
indisponível — o áudio original foi devolvido; o motivo está em
``GET /health``, campo ``rvc.reason``) ou ``disabled`` (sem provedor
configurado).
"""

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from app.schemas.synthesis import SynthesisRequest
from app.services.errors import ProviderError
from app.services.speech import synthesize_speech

router = APIRouter()


@router.post("/synthesize")
def post_synthesize(request: SynthesisRequest) -> Response:
    """Recebe um texto e devolve o áudio correspondente."""
    try:
        result = synthesize_speech(text=request.text)
    except ProviderError as exc:
        raise HTTPException(status_code=503, detail=exc.message) from exc
    headers = {"X-Koinonia-RVC": result.rvc_status}
    if result.rvc_status == "converted":
        headers["X-Koinonia-RVC-Segments"] = str(result.segments)
        if result.total_rvc_seconds is not None:
            headers["X-Koinonia-RVC-Seconds"] = (
                f"{result.total_rvc_seconds:.2f}"
            )
    return Response(
        content=result.audio_bytes,
        media_type=result.media_type,
        headers=headers,
    )
