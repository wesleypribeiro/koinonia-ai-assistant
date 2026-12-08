"""Serviço de saúde do backend."""

from app.config import settings
from app.schemas.health import HealthResponse, RVCHealthStatus
from app.services.voice_provider import get_default_provider


def get_health_status() -> HealthResponse:
    """Retorna o estado atual do serviço, incluindo o RVC local."""
    provider = get_default_provider()
    engine = provider.engine if provider is not None else None
    rvc_status = RVCHealthStatus(
        available=provider.is_available if provider is not None else False,
        reason=(
            provider.unavailable_reason
            if provider is not None
            else "Provedor RVC local não configurado."
        ),
        provider=provider.name if provider is not None else None,
        model=(
            engine.model_name
            if engine is not None and engine.is_loaded
            else None
        ),
    )
    return HealthResponse(
        status="ok",
        service="koinonia-ai-assistant",
        environment=settings.app_env,
        rvc=rvc_status,
    )
