"""Testes do endpoint de chat e do serviço de LLM.

Todos os testes usam clientes falsos: nenhum chama a OpenAI API de
verdade. A chave real nunca é necessária aqui.
"""

from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.schemas.chat import ChatMessage
from app.services.errors import ProviderError
from app.services.llm import ChatReply, generate_reply

client = TestClient(app)


class _FakeCompletions:
    """Falso de ``client.chat.completions`` que registra as mensagens."""

    def __init__(self, reply: str = "Olá! Como posso ajudar?") -> None:
        self.reply = reply
        self.calls: list[dict] = []

    def create(self, **kwargs) -> SimpleNamespace:
        self.calls.append(kwargs)
        return SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(
                        content=self.reply, tool_calls=None
                    )
                )
            ]
        )


class _FakeChatClient:
    def __init__(self, reply: str = "Olá! Como posso ajudar?") -> None:
        self.chat = SimpleNamespace(completions=_FakeCompletions(reply))


def test_generate_reply_sends_system_prompt_history_and_message() -> None:
    fake = _FakeChatClient()
    history = [ChatMessage(role="user", content="Oi"), ChatMessage(role="assistant", content="Olá!")]
    result = generate_reply(history=history, message="Tudo bem?", client=fake)
    assert result.reply == "Olá! Como posso ajudar?"
    assert result.actions == []
    sent = fake.chat.completions.calls[0]["messages"]
    assert sent[0] == {"role": "system", "content": settings.system_prompt}
    # Data/hora atuais + instruções da lista (lista-local-tarefas).
    assert sent[1]["role"] == "system"
    assert "criar_tarefa" in sent[1]["content"]
    assert sent[2] == {"role": "user", "content": "Oi"}
    assert sent[3] == {"role": "assistant", "content": "Olá!"}
    assert sent[4] == {"role": "user", "content": "Tudo bem?"}
    assert fake.chat.completions.calls[0]["model"] == settings.openai_model


def test_generate_reply_uses_configured_system_prompt(monkeypatch) -> None:
    """Trocar o system prompt muda a personalidade, sem mudar o código."""
    monkeypatch.setattr(settings, "system_prompt", "Você é um pirata. Fale como um pirata.")
    fake = _FakeChatClient()
    generate_reply(history=[], message="Oi", client=fake)
    sent = fake.chat.completions.calls[0]["messages"]
    assert sent[0]["content"] == "Você é um pirata. Fale como um pirata."


def test_generate_reply_raises_provider_error_when_llm_fails() -> None:
    class _FailingCompletions:
        def create(self, **kwargs):
            raise RuntimeError("boom")

    fake = SimpleNamespace(chat=SimpleNamespace(completions=_FailingCompletions()))
    with pytest.raises(ProviderError, match="provedor de linguagem") as failure:
        generate_reply(history=[], message="Oi", client=fake)
    assert "boom" not in str(failure.value)


def test_chat_endpoint_returns_reply(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.routers.chat.generate_reply",
        lambda **kwargs: ChatReply(reply="Resposta de teste."),
    )
    response = client.post(
        "/chat",
        json={"message": "Olá", "history": [{"role": "user", "content": "Oi"}]},
    )
    assert response.status_code == 200
    assert response.json() == {"reply": "Resposta de teste.", "actions": []}


def test_chat_endpoint_returns_503_when_llm_fails(monkeypatch) -> None:
    def _fail(**kwargs):
        raise ProviderError("indisponível", provider="openai")

    monkeypatch.setattr("app.routers.chat.generate_reply", _fail)
    response = client.post("/chat", json={"message": "Olá", "history": []})
    assert response.status_code == 503
    assert "indisponível" in response.json()["detail"]


def test_chat_endpoint_returns_503_without_api_key() -> None:
    """Sem OPENAI_API_KEY no ambiente, o chat falha explicitamente."""
    assert settings.openai_api_key is None
    response = client.post("/chat", json={"message": "Olá", "history": []})
    assert response.status_code == 503
    assert "OPENAI_API_KEY" in response.json()["detail"]


def test_chat_endpoint_rejects_empty_message() -> None:
    response = client.post("/chat", json={"message": "", "history": []})
    assert response.status_code == 422


def test_chat_endpoint_rejects_history_above_limit() -> None:
    history = [{"role": "user", "content": "oi"}] * (settings.max_history_messages + 1)
    response = client.post("/chat", json={"message": "Olá", "history": history})
    assert response.status_code == 422
