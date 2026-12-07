"""Rota de saúde do backend."""

from fastapi import APIRouter

from app.schemas.health import HealthResponse
from app.services.health import get_health_status

router = APIRouter()


@router.get("/health", response_model=HealthResponse)
def read_health() -> HealthResponse:
    """Retorna o estado do serviço (HTTP 200 quando saudável)."""
    return get_health_status()
