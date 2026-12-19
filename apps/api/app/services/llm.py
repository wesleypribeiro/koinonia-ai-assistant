"""Serviço de conversa com o LLM (OpenAI API).

O backend é sem estado para a conversa: o histórico da sessão vive no
frontend e chega em cada requisição. A chave da OpenAI API é lida
somente do ambiente (``app.config``) e nunca atravessa o frontend. O
``client`` é injetável para que os testes usem um falso sem chamar a
API de verdade.

Tool calling (change lista-local-tarefas): o modelo recebe as
ferramentas da lista local e pode pedir a execução delas durante a
resposta. O laço é limitado a ``MAX_TOOL_ROUNDS`` rodadas de
ferramentas; depois disso, uma última chamada sem ferramentas pede o
texto final — nunca um laço infinito gastando chamadas pagas. Erro de
ferramenta volta para o modelo explicar falando; só falha do próprio
LLM vira ``ProviderError``.
"""

import logging
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Callable

from app.config import settings
from app.schemas.chat import ChatAction, ChatMessage
from app.services.errors import ProviderError
from app.services.tools import TaskTools, get_default_task_tools

logger = logging.getLogger(__name__)

MAX_TOOL_ROUNDS = 4

_WEEKDAYS_PT_BR = (
    "segunda-feira",
    "terça-feira",
    "quarta-feira",
    "quinta-feira",
    "sexta-feira",
    "sábado",
    "domingo",
)

_TOOL_INSTRUCTIONS = (
    "Você tem acesso à lista local de tarefas do usuário pelas "
    "ferramentas criar_tarefa, listar_tarefas, concluir_tarefa e "
    "apagar_tarefa. Quando ele pedir para adicionar, anotar, lembrar, "
    "listar, concluir ou apagar uma tarefa, use a ferramenta "
    "correspondente e confirme falando o que foi feito, com o título "
    "e o vencimento quando houver. Para identificar uma tarefa antes "
    'de concluir ou apagar, use listar_tarefas com periodo="todas", '
    "inclusive se ela vencer amanhã. Se houver ambiguidade, peça o "
    "título exato e não altere a lista. Antes de apagar, pergunte se "
    "o usuário confirma a exclusão daquela tarefa. Só após confirmação "
    "explícita em resposta à pergunta, consulte a lista novamente para "
    "obter o id atual e chame apagar_tarefa para a tarefa confirmada. "
    "Só anuncie a exclusão se apagar_tarefa retornar sucesso neste turno. "
    "Se uma ferramenta retornar erro, explique o "
    "problema de forma simples e pergunte o que falta. Não invente "
    "tarefas: só afirme o que as ferramentas retornarem."
)


@dataclass
class ChatReply:
    """Texto da resposta + ações executadas durante ela."""

    reply: str
    actions: list[ChatAction] = field(default_factory=list)


def _get_openai_client() -> Any:
    """Cria o cliente OpenAI, ou falha explicitamente sem a chave."""
    if not settings.openai_api_key:
        raise ProviderError(
            "OPENAI_API_KEY não configurada no backend.",
            provider="openai",
        )
    from openai import OpenAI

    return OpenAI(api_key=settings.openai_api_key)


def _context_message(now: datetime) -> str:
    """Data/hora atuais + instruções das ferramentas, para o modelo."""
    weekday = _WEEKDAYS_PT_BR[now.weekday()]
    stamp = now.strftime("%Y-%m-%d %H:%M")
    return (
        f"Agora é {weekday}, {stamp} ({settings.tasks_timezone}). "
        "Use essa data e hora para resolver pedidos relativos como "
        "'hoje', 'amanhã às 14h' e 'daqui a uma hora'. "
        f"{_TOOL_INSTRUCTIONS}"
    )


def _serialize_tool_call(tool_call: Any) -> dict[str, Any]:
    """Tool call do SDK (ou do falso dos testes) como mensagem."""
    function = tool_call.function
    return {
        "id": tool_call.id,
        "type": "function",
        "function": {
            "name": function.name,
            "arguments": function.arguments,
        },
    }


def _create_completion(
    client: Any,
    messages: list[dict[str, Any]],
    *,
    tools: list[dict[str, Any]] | None,
) -> Any:
    kwargs: dict[str, Any] = {
        "model": settings.openai_model,
        "messages": messages,
    }
    if tools is not None:
        kwargs["tools"] = tools
        kwargs["tool_choice"] = "auto"
    try:
        return client.chat.completions.create(**kwargs)
    except Exception:
        raise ProviderError(
            "O provedor de linguagem falhou. Tente novamente.",
            provider="openai",
        ) from None


def generate_reply(
    *,
    history: list[ChatMessage],
    message: str,
    client: Any | None = None,
    tools: TaskTools | None = None,
    clock: Callable[[], datetime] | None = None,
) -> ChatReply:
    """Gera a resposta do LLM, executando ferramentas se ele pedir.

    O system prompt configurável (``SYSTEM_PROMPT``) é aplicado a
    todas as chamadas, seguido da data/hora atuais e das instruções
    da lista. Levanta ``ProviderError`` quando o provedor falha ou a
    resposta vem vazia.
    """
    client = client if client is not None else _get_openai_client()
    task_tools = tools if tools is not None else get_default_task_tools()
    now = clock() if clock is not None else task_tools.store.now()
    if now.tzinfo is None:
        now = now.replace(tzinfo=settings.tasks_tzinfo)
    else:
        now = now.astimezone(settings.tasks_tzinfo)

    messages: list[dict[str, Any]] = [
        {"role": "system", "content": settings.system_prompt},
        {"role": "system", "content": _context_message(now)},
        *[{"role": item.role, "content": item.content} for item in history],
        {"role": "user", "content": message},
    ]
    definitions = task_tools.definitions()
    actions: list[ChatAction] = []

    for _round in range(MAX_TOOL_ROUNDS):
        response = _create_completion(client, messages, tools=definitions)
        reply_message = response.choices[0].message
        tool_calls = getattr(reply_message, "tool_calls", None) or []
        if not tool_calls:
            return ChatReply(
                reply=_require_text(reply_message.content),
                actions=actions,
            )
        messages.append(
            {
                "role": "assistant",
                "content": reply_message.content,
                "tool_calls": [
                    _serialize_tool_call(tool_call)
                    for tool_call in tool_calls
                ],
            }
        )
        for tool_call in tool_calls:
            execution = task_tools.execute(
                tool_call.function.name, tool_call.function.arguments
            )
            if execution.summary is not None:
                actions.append(
                    ChatAction(
                        tool=execution.tool, summary=execution.summary
                    )
                )
            messages.append(
                {
                    "role": "tool",
                    "tool_call_id": tool_call.id,
                    "content": execution.content,
                }
            )

    # Limite de rodadas atingido: uma última chamada sem ferramentas
    # pede o texto final com o que já foi executado — sem executar
    # mais nada e sem laço infinito.
    logger.warning(
        "Limite de %s rodadas de ferramentas atingido numa resposta.",
        MAX_TOOL_ROUNDS,
    )
    response = _create_completion(client, messages, tools=None)
    content = response.choices[0].message.content
    if content and content.strip():
        return ChatReply(reply=content.strip(), actions=actions)
    return ChatReply(
        reply=(
            "Executei o que consegui na lista, mas não fechei a "
            "resposta. Pode repetir o pedido?"
        ),
        actions=actions,
    )


def _require_text(content: str | None) -> str:
    if not content or not content.strip():
        raise ProviderError(
            "O provedor de linguagem retornou uma resposta vazia.",
            provider="openai",
        )
    return content.strip()
