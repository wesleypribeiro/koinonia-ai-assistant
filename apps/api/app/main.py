"""Ponto de entrada do backend FastAPI.

Importar este módulo valida a configuração (``app.config``): se uma
variável de ambiente obrigatória estiver ausente, a importação falha
com ``RuntimeError`` identificando a variável, e o serviço não inicia.
"""

from fastapi import FastAPI

from app.config import settings  # noqa: F401 — a importação valida o ambiente
from app.routers import chat, health, synthesize, transcribe

app = FastAPI(
    title="Koinonia AI Assistant",
    description="Backend do Koinonia AI Assistant.",
    version="0.1.0",
)

app.include_router(health.router)
app.include_router(chat.router)
app.include_router(transcribe.router)
app.include_router(synthesize.router)


@app.get("/", include_in_schema=False)
def read_root() -> dict[str, str]:
    """Rota raiz informativa; o contrato de saúde é ``GET /health``."""
    return {"service": "koinonia-ai-assistant", "environment": settings.app_env}
