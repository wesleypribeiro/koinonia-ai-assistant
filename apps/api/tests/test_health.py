"""Testes do endpoint de saúde."""

from fastapi.testclient import TestClient

from app.main import app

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
        },
    }
