"""Esquema de resposta do endpoint de saúde."""

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Corpo de resposta de ``GET /health``."""

    status: str
    service: str
    environment: str
