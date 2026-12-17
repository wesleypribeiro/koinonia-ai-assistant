"""Rota de leitura da lista local de tarefas.

Somente leitura na v1 (change lista-local-tarefas): a escrita acontece
só pelas ferramentas da conversa (voz/texto), para o comportamento ser
um só. O painel do console lê daqui ao abrir e após cada comando.
"""

from fastapi import APIRouter

from app.schemas.tasks import TaskListResponse, TaskResponse
from app.services.tools import get_default_task_store

router = APIRouter()


@router.get("/tasks", response_model=TaskListResponse)
def get_tasks() -> TaskListResponse:
    """Devolve a lista atual completa, como no arquivo local."""
    store = get_default_task_store()
    return TaskListResponse(
        tarefas=[
            TaskResponse(**task.to_dict()) for task in store.list_tasks()
        ]
    )
