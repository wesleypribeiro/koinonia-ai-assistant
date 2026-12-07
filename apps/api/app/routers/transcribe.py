"""Rota de transcrição de fala (Whisper API, pelo backend)."""

from fastapi import APIRouter, File, HTTPException, UploadFile

from app.schemas.transcription import TranscriptionResponse
from app.services.errors import ProviderError
from app.services.transcription import transcribe_audio

router = APIRouter()


@router.post("/transcribe", response_model=TranscriptionResponse)
async def post_transcribe(file: UploadFile = File(...)) -> TranscriptionResponse:
    """Recebe um áudio, valida-o e devolve o texto em português brasileiro."""
    audio_bytes = await file.read()
    try:
        text = transcribe_audio(audio_bytes=audio_bytes, filename=file.filename)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ProviderError as exc:
        raise HTTPException(status_code=503, detail=exc.message) from exc
    return TranscriptionResponse(text=text)
