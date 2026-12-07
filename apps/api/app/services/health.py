"""Serviço de saúde do backend."""

from app.config import settings
from app.schemas.health import HealthResponse


def get_health_status() -> HealthResponse:
    """Retorna o estado atual do serviço."""
    return HealthResponse(
        status="ok",
        service="koinonia-ai-assistant",
        environment=settings.app_env,
    )
