"""Testes das ferramentas da lista e dos contratos /chat e /tasks.

Cliente OpenAI falso e arquivo temporário: nenhum teste chama
serviço externo nem toca a lista real.
"""

import json
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

from app.main import app
from app.schemas.chat import ChatMessage
from app.services.llm import ChatReply, generate_reply
from app.services.tasks import TaskStore
from app.services.tools import TaskTools

TZ = ZoneInfo("America/Sao_Paulo")
# Quinta-feira, 2026-12-17 00:23 em America/Sao_Paulo.
NOW = datetime(2026, 12, 17, 0, 23, tzinfo=TZ)

client = TestClient(app)


def _tools(tmp_path: Path) -> TaskTools:
    store = TaskStore(
        tmp_path / "tarefas.json", TZ, clock=lambda: NOW
    )
    return TaskTools(store)


def _payload(execution) -> dict:
    return json.loads(execution.content)


# -- ferramentas ------------------------------------------------------


def test_criar_tarefa_sem_vencimento(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    execution = tools.execute(
        "criar_tarefa", json.dumps({"titulo": "comprar leite"})
    )
    assert execution.succeeded
    assert execution.summary == "Tarefa criada: comprar leite"
    payload = _payload(execution)
    assert payload["ok"] is True
    assert payload["tarefa"]["titulo"] == "comprar leite"
    assert payload["tarefa"]["vencimento"] is None


def test_criar_tarefa_com_vencimento(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    execution = tools.execute(
        "criar_tarefa",
        json.dumps(
            {
                "titulo": "dentista",
                "vencimento": "2026-12-18T14:00:00-03:00",
            }
        ),
    )
    assert execution.succeeded
    assert "18/12/2026 às 14:00" in (execution.summary or "")
    assert _payload(execution)["tarefa"]["vencimento"] == (
        "2026-12-18T14:00:00-03:00"
    )


def test_criar_tarefa_vencimento_invalido_nao_cria(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    execution = tools.execute(
        "criar_tarefa",
        json.dumps({"titulo": "dentista", "vencimento": "amanhã de tarde"}),
    )
    assert not execution.succeeded
    assert _payload(execution)["ok"] is False
    assert "inválido" in _payload(execution)["erro"]
    assert tools.store.list_tasks() == []


def test_criar_tarefa_sem_titulo_e_erro(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    execution = tools.execute("criar_tarefa", json.dumps({"titulo": "  "}))
    assert not execution.succeeded
    assert tools.store.list_tasks() == []


def test_listar_hoje_ordena_e_filtra(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    tools.execute(
        "criar_tarefa",
        json.dumps(
            {"titulo": "amanhã", "vencimento": "2026-12-18T09:00:00-03:00"}
        ),
    )
    tools.execute("criar_tarefa", json.dumps({"titulo": "sem prazo"}))
    tools.execute(
        "criar_tarefa",
        json.dumps(
            {"titulo": "hoje cedo", "vencimento": "2026-12-17T08:00:00-03:00"}
        ),
    )
    feita = tools.execute(
        "criar_tarefa", json.dumps({"titulo": "já feita"})
    )
    tools.execute(
        "concluir_tarefa",
        json.dumps({"id": _payload(feita)["tarefa"]["id"]}),
    )
    execution = tools.execute(
        "listar_tarefas", json.dumps({"periodo": "hoje"})
    )
    titulos = [t["titulo"] for t in _payload(execution)["tarefas"]]
    # Pendentes de hoje, pendentes sem vencimento, concluídas hoje.
    # A de amanhã não entra em "hoje".
    assert titulos == ["hoje cedo", "sem prazo", "já feita"]


def test_listar_pendentes_e_todas(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    tools.execute("criar_tarefa", json.dumps({"titulo": "pendente"}))
    feita = tools.execute("criar_tarefa", json.dumps({"titulo": "feita"}))
    tools.execute(
        "concluir_tarefa",
        json.dumps({"id": _payload(feita)["tarefa"]["id"]}),
    )
    pendentes = tools.execute(
        "listar_tarefas", json.dumps({"periodo": "pendentes"})
    )
    assert [t["titulo"] for t in _payload(pendentes)["tarefas"]] == [
        "pendente"
    ]
    todas = tools.execute("listar_tarefas", json.dumps({"periodo": "todas"}))
    assert [t["titulo"] for t in _payload(todas)["tarefas"]] == [
        "pendente",
        "feita",
    ]


def test_listar_periodo_invalido_e_erro(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    execution = tools.execute(
        "listar_tarefas", json.dumps({"periodo": "semana"})
    )
    assert not execution.succeeded


def test_concluir_por_titulo_unico(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    tools.execute("criar_tarefa", json.dumps({"titulo": "comprar leite"}))
    execution = tools.execute(
        "concluir_tarefa", json.dumps({"titulo": "leite"})
    )
    assert execution.succeeded
    assert tools.store.list_tasks()[0].concluida is True


def test_concluir_titulo_ambiguo_nao_altera(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    tools.execute("criar_tarefa", json.dumps({"titulo": "comprar leite"}))
    tools.execute("criar_tarefa", json.dumps({"titulo": "comprar pão"}))
    execution = tools.execute(
        "concluir_tarefa", json.dumps({"titulo": "comprar"})
    )
    assert not execution.succeeded
    assert "Mais de uma" in _payload(execution)["erro"]
    assert all(not t.concluida for t in tools.store.list_tasks())


def test_concluir_titulo_inexistente_e_erro(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    execution = tools.execute(
        "concluir_tarefa", json.dumps({"titulo": "dentista"})
    )
    assert not execution.succeeded
    assert "Nenhuma tarefa" in _payload(execution)["erro"]


def test_apagar_por_id_e_por_titulo(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    criada = tools.execute(
        "criar_tarefa", json.dumps({"titulo": "comprar leite"})
    )
    tools.execute("criar_tarefa", json.dumps({"titulo": "dentista"}))
    apagada = tools.execute(
        "apagar_tarefa",
        json.dumps({"id": _payload(criada)["tarefa"]["id"]}),
    )
    assert apagada.succeeded
    apagada = tools.execute(
        "apagar_tarefa", json.dumps({"titulo": "dentista"})
    )
    assert apagada.succeeded
    assert tools.store.list_tasks() == []


def test_ferramenta_desconhecida_e_argumentos_invalidos(
    tmp_path: Path,
) -> None:
    tools = _tools(tmp_path)
    assert not tools.execute("apagar_luzes", "{}").succeeded
    assert not tools.execute("criar_tarefa", "não é json").succeeded
    assert not tools.execute("concluir_tarefa", "{}").succeeded


# -- laço de tool calling ----------------------------------------------


def _tool_call(call_id: str, name: str, arguments: dict) -> SimpleNamespace:
    return SimpleNamespace(
        id=call_id,
        type="function",
        function=SimpleNamespace(
            name=name, arguments=json.dumps(arguments)
        ),
    )


def _message(content=None, tool_calls=None) -> SimpleNamespace:
    return SimpleNamespace(
        choices=[
            SimpleNamespace(
                message=SimpleNamespace(
                    content=content, tool_calls=tool_calls
                )
            )
        ]
    )


class _ScriptedCompletions:
    """Falso que devolve respostas roteirizadas e registra chamadas."""

    def __init__(self, responses: list) -> None:
        self.responses = list(responses)
        self.calls: list[dict] = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        if self.responses:
            return self.responses.pop(0)
        return _message(content="Pronto.")


def _fake_client(responses: list) -> SimpleNamespace:
    return SimpleNamespace(
        chat=SimpleNamespace(completions=_ScriptedCompletions(responses))
    )


def test_reply_without_tool_call(tmp_path: Path) -> None:
    fake = _fake_client([_message(content="Olá! Tudo bem?")])
    result = generate_reply(
        history=[],
        message="Oi",
        client=fake,
        tools=_tools(tmp_path),
        clock=lambda: NOW,
    )
    assert result.reply == "Olá! Tudo bem?"
    assert result.actions == []
    call = fake.chat.completions.calls[0]
    assert [t["function"]["name"] for t in call["tools"]] == [
        "criar_tarefa",
        "listar_tarefas",
        "concluir_tarefa",
        "apagar_tarefa",
    ]
    # A data/hora atuais vão no contexto, no fuso da lista.
    context = call["messages"][1]["content"]
    assert "quinta-feira, 2026-12-17 00:23" in context
    assert "America/Sao_Paulo" in context
    assert "apagar_tarefa" in context


def test_reply_executes_tool_and_confirms(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    fake = _fake_client(
        [
            _message(
                tool_calls=[
                    _tool_call(
                        "call-1", "criar_tarefa", {"titulo": "comprar leite"}
                    )
                ]
            ),
            _message(content="Adicionei comprar leite na lista."),
        ]
    )
    result = generate_reply(
        history=[],
        message="Adiciona comprar leite",
        client=fake,
        tools=tools,
        clock=lambda: NOW,
    )
    assert result.reply == "Adicionei comprar leite na lista."
    assert [(a.tool, a.summary) for a in result.actions] == [
        ("criar_tarefa", "Tarefa criada: comprar leite")
    ]
    assert [t.titulo for t in tools.store.list_tasks()] == ["comprar leite"]
    # O resultado da ferramenta voltou para o modelo.
    second_call_messages = fake.chat.completions.calls[1]["messages"]
    tool_messages = [m for m in second_call_messages if m["role"] == "tool"]
    assert len(tool_messages) == 1
    assert tool_messages[0]["tool_call_id"] == "call-1"
    assert json.loads(tool_messages[0]["content"])["ok"] is True


def test_reply_executes_multiple_tools_in_one_round(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    fake = _fake_client(
        [
            _message(
                tool_calls=[
                    _tool_call(
                        "call-1", "criar_tarefa", {"titulo": "comprar leite"}
                    ),
                    _tool_call(
                        "call-2", "criar_tarefa", {"titulo": "comprar pão"}
                    ),
                ]
            ),
            _message(content="Adicionei os dois."),
        ]
    )
    result = generate_reply(
        history=[],
        message="Adiciona leite e pão",
        client=fake,
        tools=tools,
        clock=lambda: NOW,
    )
    assert len(result.actions) == 2
    assert len(tools.store.list_tasks()) == 2


def test_tool_error_is_explained_without_raising(tmp_path: Path) -> None:
    fake = _fake_client(
        [
            _message(
                tool_calls=[
                    _tool_call(
                        "call-1",
                        "concluir_tarefa",
                        {"titulo": "dentista"},
                    )
                ]
            ),
            _message(content="Não achei nenhuma tarefa do dentista."),
        ]
    )
    result = generate_reply(
        history=[ChatMessage(role="user", content="Oi")],
        message="Marca o dentista como feito",
        client=fake,
        tools=_tools(tmp_path),
        clock=lambda: NOW,
    )
    assert result.reply == "Não achei nenhuma tarefa do dentista."
    assert result.actions == []
    tool_messages = [
        m
        for m in fake.chat.completions.calls[1]["messages"]
        if m["role"] == "tool"
    ]
    assert json.loads(tool_messages[0]["content"])["ok"] is False


def test_tool_round_limit_is_respected(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    endless = [
        _message(
            tool_calls=[
                _tool_call(
                    f"call-{index}",
                    "listar_tarefas",
                    {"periodo": "hoje"},
                )
            ]
        )
        for index in range(4)
    ]
    fake = _fake_client(endless + [_message(content="Aqui está a lista.")])
    result = generate_reply(
        history=[],
        message="Lista tudo de novo e de novo",
        client=fake,
        tools=tools,
        clock=lambda: NOW,
    )
    calls = fake.chat.completions.calls
    # 4 rodadas com ferramentas + 1 chamada final sem ferramentas.
    assert len(calls) == 5
    assert "tools" not in calls[-1]
    assert result.reply == "Aqui está a lista."
    assert len(result.actions) == 4


# -- contratos HTTP -----------------------------------------------------


def test_chat_endpoint_returns_actions(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.routers.chat.generate_reply",
        lambda **kwargs: ChatReply(
            reply="Adicionei comprar leite na lista.",
            actions=[
                {
                    "tool": "criar_tarefa",
                    "summary": "Tarefa criada: comprar leite",
                }
            ],
        ),
    )
    response = client.post(
        "/chat", json={"message": "Adiciona comprar leite", "history": []}
    )
    assert response.status_code == 200
    assert response.json() == {
        "reply": "Adicionei comprar leite na lista.",
        "actions": [
            {"tool": "criar_tarefa", "summary": "Tarefa criada: comprar leite"}
        ],
    }


def test_tasks_endpoint_returns_current_list(monkeypatch, tmp_path) -> None:
    tools = _tools(tmp_path)
    tools.execute("criar_tarefa", json.dumps({"titulo": "comprar leite"}))
    monkeypatch.setattr(
        "app.routers.tasks.get_default_task_store", lambda: tools.store
    )
    response = client.get("/tasks")
    assert response.status_code == 200
    body = response.json()
    assert len(body["tarefas"]) == 1
    tarefa = body["tarefas"][0]
    assert tarefa["titulo"] == "comprar leite"
    assert tarefa["concluida"] is False
    assert tarefa["vencimento"] is None
    assert set(tarefa) == {
        "id",
        "titulo",
        "vencimento",
        "concluida",
        "criada_em",
        "concluida_em",
    }


def test_exclusao_confirmada_em_outro_turno_inclui_tarefa_futura(tmp_path: Path) -> None:
    tools = _tools(tmp_path)
    outra = tools.store.create_task("revisar contrato azul")
    futura = tools.store.create_task(
        "revisar contrato verde", datetime(2026, 12, 18, 14, tzinfo=TZ)
    )
    history = [
        ChatMessage(role="user", content="Apague revisar contrato verde."),
        ChatMessage(role="assistant", content="Confirma apagar revisar contrato verde?"),
    ]
    fake = _fake_client([
        _message(tool_calls=[_tool_call("a", "listar_tarefas", {"periodo": "todas"})]),
        _message(tool_calls=[_tool_call("b", "apagar_tarefa", {"id": futura.id})]),
        _message(content="Apaguei revisar contrato verde."),
    ])
    result = generate_reply(
        history=history, message="Sim, confirmo.", client=fake,
        tools=_tools(tmp_path), clock=lambda: NOW,
    )
    messages = fake.chat.completions.calls[0]["messages"]
    assert 'periodo="todas"' in messages[1]["content"]
    assert messages[3]["content"] == history[1].content
    listing = next(m for m in messages if m.get("tool_call_id") == "a")
    assert futura.id in listing["content"]
    assert [action.tool for action in result.actions] == ["listar_tarefas", "apagar_tarefa"]
    assert [t.id for t in _tools(tmp_path).store.list_tasks()] == [outra.id]
