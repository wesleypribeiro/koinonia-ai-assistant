"""Testes do armazenamento da lista local de tarefas.

Arquivo temporário e relógio falso: nenhum teste toca a lista real.
"""

import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from app.services.tasks import TaskStore, TaskStoreError, normalize_title

TZ = ZoneInfo("America/Sao_Paulo")
NOW = datetime(2026, 12, 17, 0, 23, tzinfo=TZ)


def _store(tmp_path: Path, clock=lambda: NOW) -> TaskStore:
    return TaskStore(tmp_path / "data" / "tarefas.json", TZ, clock=clock)


def test_create_and_list_tasks(tmp_path: Path) -> None:
    store = _store(tmp_path)
    task = store.create_task("comprar leite")
    assert task.titulo == "comprar leite"
    assert task.vencimento is None
    assert task.concluida is False
    assert task.criada_em == "2026-12-17T00:23:00-03:00"
    assert task.id.startswith("t-")
    assert [item.titulo for item in store.list_tasks()] == ["comprar leite"]


def test_create_task_with_due_date(tmp_path: Path) -> None:
    store = _store(tmp_path)
    due = datetime(2026, 12, 18, 14, 0, tzinfo=TZ)
    task = store.create_task("dentista", due)
    assert task.vencimento == "2026-12-18T14:00:00-03:00"


def test_tasks_persist_between_instances(tmp_path: Path) -> None:
    _store(tmp_path).create_task("comprar leite")
    reopened = _store(tmp_path)
    assert [task.titulo for task in reopened.list_tasks()] == [
        "comprar leite"
    ]
    raw = json.loads(
        (tmp_path / "data" / "tarefas.json").read_text(encoding="utf-8")
    )
    assert raw["tarefas"][0]["titulo"] == "comprar leite"


def test_missing_file_is_empty_list(tmp_path: Path) -> None:
    assert _store(tmp_path).list_tasks() == []


def test_complete_and_delete_task(tmp_path: Path) -> None:
    store = _store(tmp_path)
    task = store.create_task("comprar leite")
    completed = store.complete_task(task.id)
    assert completed is not None
    assert completed.concluida is True
    assert completed.concluida_em == "2026-12-17T00:23:00-03:00"
    removed = store.delete_task(task.id)
    assert removed is not None
    assert removed.titulo == "comprar leite"
    assert store.list_tasks() == []
    assert store.complete_task(task.id) is None
    assert store.delete_task(task.id) is None


def test_corrupted_file_is_preserved_and_writes_are_refused(
    tmp_path: Path,
) -> None:
    path = tmp_path / "data" / "tarefas.json"
    path.parent.mkdir(parents=True)
    path.write_text("{isto não é json", encoding="utf-8")
    store = _store(tmp_path)
    assert store.list_tasks() == []
    with pytest.raises(TaskStoreError):
        store.create_task("comprar leite")
    # O arquivo original continua no disco, intacto.
    assert path.read_text(encoding="utf-8") == "{isto não é json"


def test_unexpected_format_is_treated_as_corrupted(tmp_path: Path) -> None:
    path = tmp_path / "data" / "tarefas.json"
    path.parent.mkdir(parents=True)
    path.write_text('{"outra_coisa": []}', encoding="utf-8")
    store = _store(tmp_path)
    assert store.list_tasks() == []
    with pytest.raises(TaskStoreError):
        store.create_task("comprar leite")
    assert path.read_text(encoding="utf-8") == '{"outra_coisa": []}'


def test_write_is_atomic_without_temp_leftovers(tmp_path: Path) -> None:
    store = _store(tmp_path)
    store.create_task("comprar leite")
    store.create_task("pagar a conta")
    leftovers = list((tmp_path / "data").glob(".tarefas-*.tmp"))
    assert leftovers == []
    assert len(store.list_tasks()) == 2


def test_find_by_title_ignores_case_and_accents(tmp_path: Path) -> None:
    store = _store(tmp_path)
    store.create_task("Comprar leite")
    store.create_task("Ligar para a mãe")
    assert [t.titulo for t in store.find_by_title("leite")] == [
        "Comprar leite"
    ]
    assert [t.titulo for t in store.find_by_title("LIGAR PARA A MAE")] == [
        "Ligar para a mãe"
    ]
    assert store.find_by_title("dentista") == []


def test_find_by_title_only_pending(tmp_path: Path) -> None:
    store = _store(tmp_path)
    task = store.create_task("comprar leite")
    store.complete_task(task.id)
    assert store.find_by_title("leite", only_pending=True) == []
    assert len(store.find_by_title("leite")) == 1


def test_normalize_title() -> None:
    assert normalize_title("  Comprar   LÉITE ") == "comprar leite"
