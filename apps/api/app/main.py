"""Ponto de entrada do backend FastAPI.

Importar este módulo valida a configuração (``app.config``): se uma
variável de ambiente obrigatória estiver ausente, a importação falha
com ``RuntimeError`` identificando a variável, e o serviço não inicia.

No lifespan, os dois provedores RVC são criados a partir da
configuração: o principal é o de ``RVC_PROVIDER`` (padrão
``rvc-local``) e o outro é o fallback automático quando o principal
falha. A criação nunca derruba o backend: sem modelo configurado, ou
sem a URL do Colab, o provedor fica indisponível com erro explícito e
a síntese original continua audível.
"""

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings  # noqa: F401 — a importação valida o ambiente
from app.routers import chat, health, synthesize, transcribe
from app.services.voice_provider import (
    build_colab_rvc_provider,
    build_local_rvc_provider,
    set_default_provider,
    set_fallback_provider,
)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Pré-carrega o modelo RVC e libera os provedores no desligamento."""
    local_provider = build_local_rvc_provider(settings)
    colab_provider = build_colab_rvc_provider(settings)
    if settings.rvc_provider == "rvc-colab":
        provider, fallback = colab_provider, local_provider
    else:
        provider, fallback = local_provider, colab_provider
    set_default_provider(provider)
    set_fallback_provider(fallback)
    app.state.rvc_provider = provider
    yield
    provider.unload()
    fallback.unload()
    set_default_provider(None)
    set_fallback_provider(None)


app = FastAPI(
    title="Koinonia AI Assistant",
    description="Backend do Koinonia AI Assistant.",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS restrito ao frontend local (desenvolvimento). Sem ele, o
# navegador descarta as respostas do backend mesmo com HTTP 200 — foi
# o que aconteceu na verificação da `jarvis-interface`: o uvicorn
# registrava `GET /health 200 OK`, mas a interface mostrava
# "Backend indisponível". Os cabeçalhos `X-Koinonia-RVC-*` precisam
# estar em `expose_headers` para o navegador poder lê-los.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
    expose_headers=[
        "X-Koinonia-RVC",
        "X-Koinonia-RVC-Segments",
        "X-Koinonia-RVC-Seconds",
    ],
)

app.include_router(health.router)
app.include_router(chat.router)
app.include_router(transcribe.router)
app.include_router(synthesize.router)


@app.get("/", include_in_schema=False)
def read_root() -> dict[str, str]:
    """Rota raiz informativa; o contrato de saúde é ``GET /health``."""
    return {"service": "koinonia-ai-assistant", "environment": settings.app_env}
