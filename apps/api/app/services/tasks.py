"""Armazenamento local da lista de tarefas (change lista-local-tarefas).

A lista vive num arquivo JSON local, fora do repositório: é dado
pessoal do Wesley, sem conta externa, sem calendário e sem banco de
dados. A escrita é atômica (arquivo temporário no mesmo diretório +
rename), para uma queda no meio da gravação não corromper a lista.

Leitura tolerante: arquivo ausente é lista vazia. Arquivo corrompido
(JSON inválido ou formato inesperado) é preservado no disco — nunca
apagado em silêncio —, o erro vai para o log, a leitura responde como
lista vazia e qualquer tentativa de escrita falha com erro explícito
em vez de sobrescrever o arquivo que o Wesley ainda pode recuperar.
"""

import json
import logging
import os
import tempfile
import threading
import unicodedata
import uuid
from dataclasses import asdict, dataclass
from datetime import datetime, tzinfo
from pathlib import Path
from typing import Callable

logger = logging.getLogger(__name__)


class TaskStoreError(Exception):
    """A lista não pôde ser lida ou gravada sem risco de perder dados."""


@dataclass
class Task:
    """Uma tarefa da lista local.

    ``vencimento``, ``criada_em`` e ``concluida_em`` são ISO 8601 com
    deslocamento de fuso (ex.: ``2026-12-18T14:00:00-03:00``).
    """

    id: str
    titulo: str
    vencimento: str | None
    concluida: bool
    criada_em: str
    concluida_em: str | None

    def to_dict(self) -> dict:
        """Representação serializável (arquivo JSON e ``GET /tasks``)."""
        return asdict(self)


def normalize_title(value: str) -> str:
    """Normaliza um título para comparação: sem acentos, sem caixa.

    "Comprar LEITE", "comprar leite" e "comprar léite" (erro comum de
    transcrição) devem encontrar a mesma tarefa.
    """
    decomposed = unicodedata.normalize("NFKD", value)
    without_accents = "".join(
        char for char in decomposed if not unicodedata.combining(char)
    )
    return " ".join(without_accents.casefold().split())


class TaskStore:
    """Lista de tarefas persistida num arquivo JSON local.

    Um único processo escreve (o backend); o lock em memória cobre
    chamadas simultâneas dentro dele. ``clock`` é injetável para os
    testes usarem relógio falso.
    """

    def __init__(
        self,
        path: Path,
        timezone: tzinfo,
        clock: Callable[[], datetime] | None = None,
    ) -> None:
        self.path = path
        self.timezone = timezone
        self._clock = clock or (lambda: datetime.now(timezone))
        self._lock = threading.RLock()

    def now(self) -> datetime:
        """Data/hora atuais no fuso da lista (relógio injetável)."""
        current = self._clock()
        if current.tzinfo is None:
            return current.replace(tzinfo=self.timezone)
        return current.astimezone(self.timezone)

    # -- leitura -----------------------------------------------------

    def list_tasks(self) -> list[Task]:
        """Todas as tarefas, na ordem do arquivo.

        Arquivo ausente ou corrompido responde lista vazia (o
        corrompido é preservado e o erro vai para o log).
        """
        with self._lock:
            tasks, _corrupted = self._load()
            return tasks

    def _load(self) -> tuple[list[Task], bool]:
        """Lê o arquivo; devolve (tarefas, corrompido)."""
        if not self.path.exists():
            return [], False
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
            return self._parse(raw), False
        except (OSError, ValueError, TypeError, KeyError) as exc:
            logger.error(
                "Arquivo da lista de tarefas ilegível (%s): %s. "
                "O arquivo foi preservado; a lista responde vazia e "
                "escritas são recusadas até ele ser corrigido ou "
                "removido manualmente.",
                self.path,
                exc,
            )
            return [], True

    @staticmethod
    def _parse(raw: object) -> list[Task]:
        if not isinstance(raw, dict) or not isinstance(
            raw.get("tarefas"), list
        ):
            raise ValueError("formato esperado: {'tarefas': [...]}")
        tasks: list[Task] = []
        for item in raw["tarefas"]:
            if not isinstance(item, dict):
                raise ValueError("cada tarefa deve ser um objeto")
            task = Task(
                id=item["id"],
                titulo=item["titulo"],
                vencimento=item.get("vencimento"),
                concluida=item["concluida"],
                criada_em=item["criada_em"],
                concluida_em=item.get("concluida_em"),
            )
            if (
                not isinstance(task.id, str)
                or not isinstance(task.titulo, str)
                or not isinstance(task.concluida, bool)
                or not isinstance(task.criada_em, str)
                or (
                    task.vencimento is not None
                    and not isinstance(task.vencimento, str)
                )
                or (
                    task.concluida_em is not None
                    and not isinstance(task.concluida_em, str)
                )
            ):
                raise ValueError(f"tarefa com campos inválidos: {item!r}")
            tasks.append(task)
        return tasks

    # -- escrita -----------------------------------------------------

    def _load_for_write(self) -> list[Task]:
        tasks, corrupted = self._load()
        if corrupted:
            raise TaskStoreError(
                "O arquivo da lista de tarefas está ilegível e foi "
                "preservado para recuperação manual; nenhuma alteração "
                "foi feita."
            )
        return tasks

    def _save(self, tasks: list[Task]) -> None:
        """Grava a lista de forma atômica (temporário + rename)."""
        self.path.parent.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(
            {"tarefas": [task.to_dict() for task in tasks]},
            ensure_ascii=False,
            indent=2,
        )
        fd, tmp_name = tempfile.mkstemp(
            dir=self.path.parent, prefix=".tarefas-", suffix=".tmp"
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as tmp_file:
                tmp_file.write(payload)
                tmp_file.write("\n")
                tmp_file.flush()
                os.fsync(tmp_file.fileno())
            os.replace(tmp_name, self.path)
        except BaseException:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise

    def create_task(
        self, titulo: str, vencimento: datetime | None = None
    ) -> Task:
        """Cria uma tarefa pendente e persiste a lista."""
        with self._lock:
            tasks = self._load_for_write()
            existing_ids = {task.id for task in tasks}
            task_id = f"t-{uuid.uuid4().hex[:8]}"
            while task_id in existing_ids:
                task_id = f"t-{uuid.uuid4().hex[:8]}"
            task = Task(
                id=task_id,
                titulo=titulo,
                vencimento=(
                    vencimento.astimezone(self.timezone).isoformat(
                        timespec="seconds"
                    )
                    if vencimento is not None
                    else None
                ),
                concluida=False,
                criada_em=self.now().isoformat(timespec="seconds"),
                concluida_em=None,
            )
            tasks.append(task)
            self._save(tasks)
            return task

    def complete_task(self, task_id: str) -> Task | None:
        """Marca a tarefa como concluída; ``None`` se o id não existe."""
        with self._lock:
            tasks = self._load_for_write()
            for task in tasks:
                if task.id == task_id:
                    if not task.concluida:
                        task.concluida = True
                        task.concluida_em = self.now().isoformat(
                            timespec="seconds"
                        )
                        self._save(tasks)
                    return task
            return None

    def delete_task(self, task_id: str) -> Task | None:
        """Remove a tarefa; devolve a removida ou ``None`` sem o id."""
        with self._lock:
            tasks = self._load_for_write()
            for index, task in enumerate(tasks):
                if task.id == task_id:
                    removed = tasks.pop(index)
                    self._save(tasks)
                    return removed
            return None

    def find_by_title(
        self, titulo: str, *, only_pending: bool = False
    ) -> list[Task]:
        """Tarefas cujo título corresponde ao texto informado.

        A correspondência ignora maiúsculas e acentos e aceita o texto
        como parte do título ("leite" encontra "comprar leite") ou o
        título como parte do texto. Quem chama decide o que fazer com
        zero ou várias correspondências (ambiguidade).
        """
        needle = normalize_title(titulo)
        if not needle:
            return []
        matches = []
        for task in self.list_tasks():
            if only_pending and task.concluida:
                continue
            haystack = normalize_title(task.titulo)
            if needle == haystack or needle in haystack or haystack in needle:
                matches.append(task)
        return matches
