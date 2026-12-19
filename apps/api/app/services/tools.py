"""Ferramentas da lista local de tarefas (change lista-local-tarefas).

Este módulo sabe o que cada ferramenta faz; o ``llm.py`` sabe executar
o laço de tool calling. As únicas ferramentas são as quatro da lista
— calendário externo e automação residencial estão fora do escopo
(decisão de Wesley em 2026-12-17).

Contrato com o modelo: cada execução devolve um resultado em JSON
(``{"ok": true, ...}`` ou ``{"ok": false, "erro": "..."}``). Erro de
ferramenta nunca vira HTTP 500: volta para o modelo, que explica o
problema falando. Ações bem-sucedidas também geram um resumo legível,
que a resposta do ``POST /chat`` expõe no campo ``actions``.
"""

import json
import logging
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from app.config import settings
from app.services.tasks import Task, TaskStore, TaskStoreError

logger = logging.getLogger(__name__)

MAX_TITLE_CHARS = 500
PERIODOS = ("hoje", "pendentes", "todas")


@dataclass
class ToolExecution:
    """Resultado de uma ferramenta: conteúdo para o modelo + resumo."""

    tool: str
    content: str
    summary: str | None = None

    @property
    def succeeded(self) -> bool:
        return self.summary is not None


def _format_datetime(value: str | None) -> str | None:
    """ISO 8601 → "18/12/2026 às 14:00", para o modelo ler falando."""
    if value is None:
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return value
    return parsed.strftime("%d/%m/%Y às %H:%M")


def _task_payload(task: Task) -> dict[str, Any]:
    return {
        "id": task.id,
        "titulo": task.titulo,
        "vencimento": task.vencimento,
        "vencimento_legivel": _format_datetime(task.vencimento),
        "concluida": task.concluida,
        "concluida_em": task.concluida_em,
    }


class TaskTools:
    """As quatro ferramentas da lista, sobre um ``TaskStore``."""

    def __init__(self, store: TaskStore) -> None:
        self.store = store

    def definitions(self) -> list[dict[str, Any]]:
        """Definições no formato de tool calling da OpenAI API."""
        return [
            {
                "type": "function",
                "function": {
                    "name": "criar_tarefa",
                    "description": (
                        "Cria uma tarefa na lista local do usuário. Use "
                        "quando ele pedir para adicionar, anotar ou "
                        "lembrar de algo."
                    ),
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "titulo": {
                                "type": "string",
                                "description": "Título curto da tarefa.",
                            },
                            "vencimento": {
                                "type": "string",
                                "description": (
                                    "Data e hora do vencimento em ISO "
                                    "8601 com fuso (ex.: "
                                    "2026-12-18T14:00:00-03:00), resolvida "
                                    "a partir da data/hora atuais "
                                    "informadas no contexto. Omita "
                                    "quando não houver prazo."
                                ),
                            },
                        },
                        "required": ["titulo"],
                        "additionalProperties": False,
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "listar_tarefas",
                    "description": (
                        "Lista as tarefas da lista local. Use para "
                        "responder o que o usuário tem para hoje, o que "
                        "está pendente ou a lista inteira — e antes de "
                        'concluir ou apagar, use periodo="todas" para obter os ids.'
                    ),
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "periodo": {
                                "type": "string",
                                "enum": list(PERIODOS),
                                "description": (
                                    "'hoje': pendentes com vencimento "
                                    "hoje, pendentes sem vencimento e "
                                    "concluídas hoje. 'pendentes': todas "
                                    "as pendentes. 'todas': a lista "
                                    "inteira. Padrão: 'hoje'."
                                ),
                            }
                        },
                        "additionalProperties": False,
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "concluir_tarefa",
                    "description": (
                        "Marca uma tarefa como concluída, localizada "
                        "pelo id (preferido, vindo de listar_tarefas) "
                        "ou pelo título."
                    ),
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "id": {
                                "type": "string",
                                "description": "Id da tarefa (ex.: t-1a2b3c4d).",
                            },
                            "titulo": {
                                "type": "string",
                                "description": "Título da tarefa, se o id não for conhecido.",
                            },
                        },
                        "additionalProperties": False,
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "apagar_tarefa",
                    "description": (
                        "Apaga uma tarefa da lista local, localizada "
                        "pelo id (preferido, vindo de listar_tarefas) "
                        "ou pelo título. Só chame depois de o usuário "
                        "confirmar o apagamento na conversa."
                    ),
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "id": {
                                "type": "string",
                                "description": "Id da tarefa (ex.: t-1a2b3c4d).",
                            },
                            "titulo": {
                                "type": "string",
                                "description": "Título da tarefa, se o id não for conhecido.",
                            },
                        },
                        "additionalProperties": False,
                    },
                },
            },
        ]

    def execute(self, name: str, arguments: str) -> ToolExecution:
        """Executa uma ferramenta pedida pelo modelo.

        Nunca levanta por erro de argumento ou de lista: o erro volta
        como conteúdo para o modelo explicar falando.
        """
        try:
            args = json.loads(arguments) if arguments.strip() else {}
        except (ValueError, AttributeError):
            return self._error(name, "Argumentos inválidos (JSON ilegível).")
        if not isinstance(args, dict):
            return self._error(name, "Argumentos inválidos (esperado objeto).")
        handlers = {
            "criar_tarefa": self._criar_tarefa,
            "listar_tarefas": self._listar_tarefas,
            "concluir_tarefa": self._concluir_tarefa,
            "apagar_tarefa": self._apagar_tarefa,
        }
        handler = handlers.get(name)
        if handler is None:
            return self._error(name, f"Ferramenta desconhecida: {name}.")
        try:
            return handler(args)
        except TaskStoreError as exc:
            return self._error(name, str(exc))
        except Exception:  # noqa: BLE001 — erro vira explicação falada
            logger.exception("Falha inesperada na ferramenta %s", name)
            return self._error(
                name, "Não foi possível executar a ação na lista."
            )

    # -- ferramentas --------------------------------------------------

    def _criar_tarefa(self, args: dict[str, Any]) -> ToolExecution:
        titulo = args.get("titulo")
        if not isinstance(titulo, str) or not titulo.strip():
            return self._error(
                "criar_tarefa", "O título da tarefa é obrigatório."
            )
        titulo = titulo.strip()
        if len(titulo) > MAX_TITLE_CHARS:
            return self._error(
                "criar_tarefa",
                f"O título é longo demais (máximo {MAX_TITLE_CHARS} caracteres).",
            )
        vencimento = None
        raw_vencimento = args.get("vencimento")
        if raw_vencimento is not None:
            if not isinstance(raw_vencimento, str):
                return self._error(
                    "criar_tarefa", "O vencimento deve ser texto ISO 8601."
                )
            vencimento = self._parse_vencimento(raw_vencimento)
            if vencimento is None:
                return self._error(
                    "criar_tarefa",
                    f"Vencimento inválido: {raw_vencimento!r}. Use ISO "
                    "8601 com fuso (ex.: 2026-12-18T14:00:00-03:00).",
                )
        task = self.store.create_task(titulo, vencimento)
        summary = f"Tarefa criada: {task.titulo}"
        if task.vencimento is not None:
            summary += f" (vencimento: {_format_datetime(task.vencimento)})"
        return self._ok(
            "criar_tarefa", {"tarefa": _task_payload(task)}, summary
        )

    def _listar_tarefas(self, args: dict[str, Any]) -> ToolExecution:
        periodo = args.get("periodo", "hoje")
        if periodo not in PERIODOS:
            return self._error(
                "listar_tarefas",
                f"Período inválido: {periodo!r}. Use hoje, pendentes ou todas.",
            )
        tasks = self._filter_tasks(periodo)
        return self._ok(
            "listar_tarefas",
            {
                "periodo": periodo,
                "tarefas": [_task_payload(task) for task in tasks],
            },
            f"Lista de tarefas consultada ({periodo}): "
            f"{len(tasks)} {'tarefa' if len(tasks) == 1 else 'tarefas'}",
        )

    def _concluir_tarefa(self, args: dict[str, Any]) -> ToolExecution:
        task, error = self._resolve(args, only_pending=True)
        if error is not None:
            return self._error("concluir_tarefa", error)
        assert task is not None
        completed = self.store.complete_task(task.id)
        if completed is None:
            return self._error(
                "concluir_tarefa", "A tarefa não foi encontrada."
            )
        return self._ok(
            "concluir_tarefa",
            {"tarefa": _task_payload(completed)},
            f"Tarefa concluída: {completed.titulo}",
        )

    def _apagar_tarefa(self, args: dict[str, Any]) -> ToolExecution:
        task, error = self._resolve(args, only_pending=False)
        if error is not None:
            return self._error("apagar_tarefa", error)
        assert task is not None
        removed = self.store.delete_task(task.id)
        if removed is None:
            return self._error("apagar_tarefa", "A tarefa não foi encontrada.")
        return self._ok(
            "apagar_tarefa",
            {"tarefa": _task_payload(removed)},
            f"Tarefa apagada: {removed.titulo}",
        )

    # -- apoio ---------------------------------------------------------

    def _parse_vencimento(self, value: str) -> datetime | None:
        text = value.strip()
        if text.endswith(("Z", "z")):
            text = f"{text[:-1]}+00:00"
        try:
            parsed = datetime.fromisoformat(text)
        except ValueError:
            return None
        if parsed.tzinfo is None:
            # Sem fuso no texto: interpreta no fuso da lista.
            parsed = parsed.replace(tzinfo=self.store.timezone)
        return parsed.astimezone(self.store.timezone)

    def _resolve(
        self, args: dict[str, Any], *, only_pending: bool
    ) -> tuple[Task | None, str | None]:
        """Localiza a tarefa por id ou título único."""
        task_id = args.get("id")
        titulo = args.get("titulo")
        if isinstance(task_id, str) and task_id.strip():
            for task in self.store.list_tasks():
                if task.id == task_id.strip():
                    if only_pending and task.concluida:
                        return None, (
                            f"A tarefa '{task.titulo}' já está concluída."
                        )
                    return task, None
            return None, f"Nenhuma tarefa com o id {task_id.strip()}."
        if isinstance(titulo, str) and titulo.strip():
            matches = self.store.find_by_title(
                titulo, only_pending=only_pending
            )
            if len(matches) == 1:
                return matches[0], None
            if not matches:
                if only_pending:
                    completed = self.store.find_by_title(titulo)
                    if completed:
                        return None, (
                            f"A tarefa '{completed[0].titulo}' já está "
                            "concluída."
                        )
                return None, (
                    f"Nenhuma tarefa encontrada com o título '{titulo.strip()}'."
                )
            candidates = "; ".join(
                f"{task.titulo} (id {task.id})" for task in matches
            )
            return None, (
                "Mais de uma tarefa corresponde ao título; pergunte ao "
                f"usuário qual delas: {candidates}."
            )
        return None, "Informe o id ou o título da tarefa."

    def _filter_tasks(self, periodo: str) -> list[Task]:
        tasks = self.store.list_tasks()
        now = self.store.now()
        today = now.date()

        def due_date(task: Task):
            if task.vencimento is None:
                return None
            try:
                return datetime.fromisoformat(task.vencimento).astimezone(
                    self.store.timezone
                )
            except ValueError:
                return None

        def pending_key(task: Task):
            due = due_date(task)
            # Com vencimento primeiro (mais cedo antes), sem vencimento
            # por último; desempate pela criação.
            return (due is None, due or now, task.criada_em)

        pending = sorted(
            (task for task in tasks if not task.concluida), key=pending_key
        )
        completed = sorted(
            (task for task in tasks if task.concluida),
            key=lambda task: task.concluida_em or task.criada_em,
        )
        if periodo == "pendentes":
            return pending
        if periodo == "todas":
            return pending + completed
        # hoje: pendentes com vencimento hoje, pendentes sem
        # vencimento e concluídas hoje, nesta ordem de leitura.
        due_today = [
            task
            for task in pending
            if (due := due_date(task)) is not None and due.date() == today
        ]
        without_due = [task for task in pending if task.vencimento is None]
        completed_today = []
        for task in completed:
            if task.concluida_em is None:
                continue
            try:
                done_at = datetime.fromisoformat(
                    task.concluida_em
                ).astimezone(self.store.timezone)
            except ValueError:
                continue
            if done_at.date() == today:
                completed_today.append(task)
        return due_today + without_due + completed_today

    @staticmethod
    def _ok(
        tool: str, payload: dict[str, Any], summary: str
    ) -> ToolExecution:
        return ToolExecution(
            tool=tool,
            content=json.dumps({"ok": True, **payload}, ensure_ascii=False),
            summary=summary,
        )

    @staticmethod
    def _error(tool: str, message: str) -> ToolExecution:
        return ToolExecution(
            tool=tool,
            content=json.dumps(
                {"ok": False, "erro": message}, ensure_ascii=False
            ),
        )


_default_tools: TaskTools | None = None
_default_key: tuple[str, str] | None = None


def get_default_task_tools() -> TaskTools:
    """Ferramentas sobre a lista configurada (instância compartilhada).

    Compartilhar a instância mantém um único lock de escrita para o
    processo. Se a configuração mudar (testes), a instância é refeita.
    """
    global _default_tools, _default_key
    key = (str(settings.tasks_file_path), settings.tasks_timezone)
    if _default_tools is None or _default_key != key:
        _default_tools = TaskTools(
            TaskStore(settings.tasks_file_path, settings.tasks_tzinfo)
        )
        _default_key = key
    return _default_tools


def get_default_task_store() -> TaskStore:
    """A lista configurada, para o ``GET /tasks``."""
    return get_default_task_tools().store
