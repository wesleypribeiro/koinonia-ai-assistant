"""Ponto de entrada do backend FastAPI.

Importar este módulo valida a configuração (``app.config``): se uma
variável de ambiente obrigatória estiver ausente, a importação falha
com ``RuntimeError`` identificando a variável, e o serviço não inicia.
"""

from fastapi import FastAPI

from app.config import settings  # noqa: F401 — a importação valida o ambiente
from app.routers import health

app = FastAPI(
    title="Koinonia AI Assistant",
    description="Backend do Koinonia AI Assistant (fundação).",
    version="0.1.0",
)

app.include_router(health.router)


@app.get("/", include_in_schema=False)
def read_root() -> dict[str, str]:
    """Rota raiz informativa; o contrato de saúde é ``GET /health``."""
    return {"service": "koinonia-ai-assistant", "environment": settings.app_env}
