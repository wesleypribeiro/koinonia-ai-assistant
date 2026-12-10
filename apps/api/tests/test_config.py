"""Testes da validação de variáveis de ambiente obrigatórias.

A validação acontece na importação de ``app.config``; por isso estes
testes exercitam o comportamento em um subprocesso com ambiente
controlado, sem contaminar o processo do Pytest.
"""

import os
import subprocess
import sys
from pathlib import Path

import pytest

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


def test_invalid_segment_seconds_fails_explicitly() -> None:
    env = {**os.environ, "APP_ENV": "test", "RVC_SEGMENT_SECONDS": "0"}
    result = _run_import_with_env(env)
    assert result.returncode != 0
    assert "RVC_SEGMENT_SECONDS" in result.stderr


def test_invalid_rvc_provider_fails_explicitly() -> None:
    env = {**os.environ, "APP_ENV": "test", "RVC_PROVIDER": "invalido"}
    result = _run_import_with_env(env)
    assert result.returncode != 0
    assert "RVC_PROVIDER" in result.stderr


def test_valid_rvc_provider_loads_settings() -> None:
    env = {**os.environ, "APP_ENV": "test", "RVC_PROVIDER": "rvc-colab"}
    result = _run_import_with_env(env)
    assert result.returncode == 0, result.stderr


def test_invalid_colab_timeout_fails_explicitly() -> None:
    env = {
        **os.environ,
        "APP_ENV": "test",
        "RVC_COLAB_TIMEOUT_SECONDS": "1",
    }
    result = _run_import_with_env(env)
    assert result.returncode != 0
    assert "RVC_COLAB_TIMEOUT_SECONDS" in result.stderr


def test_non_numeric_colab_timeout_fails_explicitly() -> None:
    env = {
        **os.environ,
        "APP_ENV": "test",
        "RVC_COLAB_TIMEOUT_SECONDS": "sessenta",
    }
    result = _run_import_with_env(env)
    assert result.returncode != 0
    assert "RVC_COLAB_TIMEOUT_SECONDS" in result.stderr


def test_non_numeric_segment_seconds_fails_explicitly() -> None:
    env = {**os.environ, "APP_ENV": "test", "RVC_SEGMENT_SECONDS": "dez"}
    result = _run_import_with_env(env)
    assert result.returncode != 0
    assert "RVC_SEGMENT_SECONDS" in result.stderr


def test_dotenv_file_supplies_missing_app_env() -> None:
    """O ``.env`` de apps/api é lido: sem ele, o backend documentado
    no README só subia com as variáveis passadas inline no comando
    (falha vista no Fedora em 2026-12-08)."""
    dotenv_path = API_ROOT / ".env"
    if dotenv_path.exists():
        pytest.skip("já existe um .env real em apps/api")
    env = {key: value for key, value in os.environ.items() if key != "APP_ENV"}
    dotenv_path.write_text("APP_ENV=test\n", encoding="utf-8")
    try:
        result = _run_import_with_env(env)
    finally:
        dotenv_path.unlink(missing_ok=True)
    assert result.returncode == 0, result.stderr


def _run_host_with_env(env: dict[str, str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [
            sys.executable,
            "-c",
            "from app.config import settings; print(settings.host)",
        ],
        cwd=API_ROOT,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


def _env_without_api_host() -> dict[str, str]:
    return {
        key: value
        for key, value in os.environ.items()
        if key not in ("APP_ENV", "API_HOST")
    }


def test_api_host_default_is_loopback() -> None:
    """Sem API_HOST, o padrão continua 127.0.0.1: a rede local NÃO é
    exposta por padrão (change versoes-fedora-android, 4.3)."""
    env = {**_env_without_api_host(), "APP_ENV": "test"}
    result = _run_host_with_env(env)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "127.0.0.1"


def test_api_host_accepts_listen_on_lan() -> None:
    """API_HOST=0.0.0.0 é aceito: o backend escuta na rede local, para
    o Android na mesma Wi-Fi (change versoes-fedora-android, 4.3)."""
    env = {**_env_without_api_host(), "APP_ENV": "test", "API_HOST": "0.0.0.0"}
    result = _run_host_with_env(env)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "0.0.0.0"


def test_api_host_accepts_lan_ip() -> None:
    env = {
        **_env_without_api_host(),
        "APP_ENV": "test",
        "API_HOST": "192.168.1.10",
    }
    result = _run_host_with_env(env)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "192.168.1.10"


def test_api_host_accepts_localhost() -> None:
    env = {
        **_env_without_api_host(),
        "APP_ENV": "test",
        "API_HOST": "localhost",
    }
    result = _run_host_with_env(env)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "localhost"


def test_api_host_rejects_invalid_value() -> None:
    env = {**_env_without_api_host(), "APP_ENV": "test", "API_HOST": "banana"}
    result = _run_host_with_env(env)
    assert result.returncode != 0
    assert "API_HOST" in result.stderr


def test_api_host_rejects_empty_value() -> None:
    env = {**_env_without_api_host(), "APP_ENV": "test", "API_HOST": ""}
    result = _run_host_with_env(env)
    assert result.returncode != 0
    assert "API_HOST" in result.stderr
