"""Testes do endpoint de saúde."""

from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.main import app
from app.services.voice_provider import set_default_provider

client = TestClient(app)


def test_health_returns_200_with_status_ok() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "koinonia-ai-assistant",
        "environment": "test",
        "rvc": {
            "available": False,
            "reason": "Provedor RVC local não configurado.",
            "provider": None,
            "model": None,
        },
    }


def test_health_reports_loaded_model_when_provider_available() -> None:
    """O /health expõe o nome do modelo carregado (tela de status)."""
    engine = SimpleNamespace(
        model_name="Eric_Cartman_PTBR", is_loaded=True
    )
    provider = SimpleNamespace(
        name="rvc-local",
        is_available=True,
        unavailable_reason=None,
        engine=engine,
    )
    set_default_provider(provider)
    try:
        response = client.get("/health")
    finally:
        set_default_provider(None)
    assert response.status_code == 200
    body = response.json()
    assert body["rvc"]["available"] is True
    assert body["rvc"]["provider"] == "rvc-local"
    assert body["rvc"]["model"] == "Eric_Cartman_PTBR"


def test_health_reports_no_model_when_provider_unavailable() -> None:
    engine = SimpleNamespace(model_name="Modelo", is_loaded=False)
    provider = SimpleNamespace(
        name="rvc-local",
        is_available=False,
        unavailable_reason="Modelo não carregado.",
        engine=engine,
    )
    set_default_provider(provider)
    try:
        response = client.get("/health")
    finally:
        set_default_provider(None)
    body = response.json()
    assert body["rvc"]["available"] is False
    assert body["rvc"]["model"] is None
