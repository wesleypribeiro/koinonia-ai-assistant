"""Esquema de resposta do endpoint de saúde."""

from pydantic import BaseModel


class RVCHealthStatus(BaseModel):
    """Estado do provedor RVC ativo em ``GET /health``."""

    available: bool
    reason: str | None = None
    # Nome do provedor ativo ("rvc-local" ou "rvc-colab"); ``None``
    # sem provedor disponível. A tela de status do provedor exibe
    # este campo.
    provider: str | None = None
    # Nome do modelo do provedor ativo; ``None`` sem provedor
    # disponível. A tela de status do provedor exibe este campo.
    model: str | None = None
    # Motivo do fallback, só quando o principal configurado está
    # indisponível e o local está ativo como fallback.
    fallback_reason: str | None = None


class HealthResponse(BaseModel):
    """Corpo de resposta de ``GET /health``."""

    status: str
    service: str
    environment: str
    rvc: RVCHealthStatus = RVCHealthStatus(
        available=False,
        reason="Provedor RVC local não configurado.",
    )
