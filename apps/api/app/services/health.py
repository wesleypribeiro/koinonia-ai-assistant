"""Serviço de saúde do backend."""

from app.config import settings
from app.schemas.health import HealthResponse, RVCHealthStatus
from app.services.voice_provider import (
    VoiceProvider,
    get_default_provider,
    get_fallback_provider,
)


def get_health_status() -> HealthResponse:
    """Retorna o estado atual do serviço, incluindo o provedor RVC ativo.

    O provedor exposto é o ativo — o que o pipeline vai usar na
    próxima síntese. Quando o principal está indisponível e o fallback
    está ativo, ``provider`` é o fallback e ``fallback_reason`` explica
    por que o principal caiu.
    """
    provider = get_default_provider()
    fallback = get_fallback_provider()
    if provider is not None and provider.is_available:
        rvc_status = RVCHealthStatus(
            available=True,
            reason=None,
            provider=provider.name,
            model=provider.model_name,
            fallback_reason=None,
        )
    elif fallback is not None and fallback.is_available:
        rvc_status = RVCHealthStatus(
            available=True,
            reason=None,
            provider=fallback.name,
            model=fallback.model_name,
            fallback_reason=_fallback_reason(provider),
        )
    elif provider is not None:
        rvc_status = RVCHealthStatus(
            available=False,
            reason=provider.unavailable_reason,
            provider=None,
            model=None,
            fallback_reason=None,
        )
    else:
        rvc_status = RVCHealthStatus(
            available=False,
            reason="Provedor RVC local não configurado.",
            provider=None,
            model=None,
            fallback_reason=None,
        )
    return HealthResponse(
        status="ok",
        service="koinonia-ai-assistant",
        environment=settings.app_env,
        rvc=rvc_status,
    )


def _fallback_reason(provider: VoiceProvider | None) -> str:
    """Explica por que o principal caiu e o fallback está ativo."""
    if provider is None:
        return "Provedor principal não configurado."
    reason = provider.unavailable_reason
    if reason:
        return f"Provedor {provider.name} indisponível: {reason}"
    return f"Provedor {provider.name} indisponível."
