"""Rota de síntese de fala (Edge TTS, em português brasileiro)."""

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from app.schemas.synthesis import SynthesisRequest
from app.services.errors import ProviderError
from app.services.speech import synthesize_speech

router = APIRouter()


@router.post("/synthesize")
def post_synthesize(request: SynthesisRequest) -> Response:
    """Recebe um texto e devolve o áudio MP3 correspondente."""
    try:
        audio_bytes = synthesize_speech(text=request.text)
    except ProviderError as exc:
        raise HTTPException(status_code=503, detail=exc.message) from exc
    return Response(content=audio_bytes, media_type="audio/mpeg")
