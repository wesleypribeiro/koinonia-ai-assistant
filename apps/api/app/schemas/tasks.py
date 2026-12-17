"""Esquemas do endpoint da lista local de tarefas."""

from pydantic import BaseModel


class TaskResponse(BaseModel):
    """Uma tarefa da lista local (somente leitura na v1)."""

    id: str
    titulo: str
    vencimento: str | None
    concluida: bool
    criada_em: str
    concluida_em: str | None


class TaskListResponse(BaseModel):
    """A lista atual completa, como no arquivo local."""

    tarefas: list[TaskResponse]
