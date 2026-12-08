"""Esquema de resposta do endpoint de saúde."""

from pydantic import BaseModel


class RVCHealthStatus(BaseModel):
    """Estado do provedor RVC local em ``GET /health``."""

    available: bool
    reason: str | None = None
    # Nome do provedor ("rvc-local"); ``None`` sem provedor.
    provider: str | None = None
    # Nome do modelo carregado (stem do .pth); ``None`` sem provedor
    # disponível. A tela de status do provedor exibe este campo.
    model: str | None = None


class HealthResponse(BaseModel):
    """Corpo de resposta de ``GET /health``."""

    status: str
    service: str
    environment: str
    rvc: RVCHealthStatus = RVCHealthStatus(
        available=False,
        reason="Provedor RVC local não configurado.",
    )
