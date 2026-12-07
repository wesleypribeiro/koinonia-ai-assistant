"""Testes da validação de variáveis de ambiente obrigatórias.

A validação acontece na importação de ``app.config``; por isso estes
testes exercitam o comportamento em um subprocesso com ambiente
controlado, sem contaminar o processo do Pytest.
"""

import os
import subprocess
import sys
from pathlib import Path

API_ROOT = Path(__file__).resolve().parent.parent


def _run_import_with_env(env: dict[str, str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-c", "from app.config import settings"],
        cwd=API_ROOT,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


def test_missing_required_env_var_fails_explicitly() -> None:
    env = {key: value for key, value in os.environ.items() if key != "APP_ENV"}
    result = _run_import_with_env(env)
    assert result.returncode != 0
    assert "APP_ENV" in result.stderr
    assert "obrigatória" in result.stderr


def test_invalid_app_env_fails_explicitly() -> None:
    env = {**os.environ, "APP_ENV": "invalido"}
    result = _run_import_with_env(env)
    assert result.returncode != 0
    assert "APP_ENV" in result.stderr


def test_valid_app_env_loads_settings() -> None:
    env = {**os.environ, "APP_ENV": "test"}
    result = _run_import_with_env(env)
    assert result.returncode == 0, result.stderr
