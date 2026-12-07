"""Rota de conversa com o LLM."""

from fastapi import APIRouter, HTTPException

from app.schemas.chat import ChatRequest, ChatResponse
from app.services.errors import ProviderError
from app.services.llm import generate_reply

router = APIRouter()


@router.post("/chat", response_model=ChatResponse)
def post_chat(request: ChatRequest) -> ChatResponse:
    """Recebe mensagem + histórico da sessão e devolve a resposta do LLM."""
    try:
        reply = generate_reply(history=request.history, message=request.message)
    except ProviderError as exc:
        raise HTTPException(status_code=503, detail=exc.message) from exc
    return ChatResponse(reply=reply)
