"""Rota de conversa com o LLM."""

from fastapi import APIRouter, HTTPException

from app.schemas.chat import ChatRequest, ChatResponse
from app.services.errors import ProviderError
from app.services.llm import generate_reply

router = APIRouter()


@router.post("/chat", response_model=ChatResponse)
def post_chat(request: ChatRequest) -> ChatResponse:
    """Mensagem + histórico → resposta do LLM e ações executadas.

    As ações (change lista-local-tarefas) são as ferramentas da lista
    local executadas durante a resposta; a interface usa a presença
    delas para recarregar o painel da lista.
    """
    try:
        result = generate_reply(
            history=request.history, message=request.message
        )
    except ProviderError as exc:
        raise HTTPException(status_code=503, detail=exc.message) from exc
    return ChatResponse(reply=result.reply, actions=result.actions)
