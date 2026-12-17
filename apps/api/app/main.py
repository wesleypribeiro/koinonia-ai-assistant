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
from app.routers import chat, health, synthesize, tasks, transcribe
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

# CORS restrito ao frontend local (desenvolvimento) e às origens do
# aplicativo Tauri. Sem ele, o navegador descarta as respostas do
# backend mesmo com HTTP 200 — foi o que aconteceu na verificação da
# `jarvis-interface`: o uvicorn registrava `GET /health 200 OK`, mas
# a interface mostrava "Backend indisponível". O app web dentro do
# shell Tauri busca a partir da origem `tauri://localhost` (desktop
# Linux/macOS) e `http://tauri.localhost` (webview do Android/Windows,
# padrão do Tauri 2; `https://` só com `useHttpsScheme`) — sem elas na
# lista, a 5.3 falha mesmo com o APK instalado e a rede alcançando o
# backend (change versoes-fedora-android, 3.1/4.1; origem http
# confirmada no aparelho em 2026-12-17). Os cabeçalhos `X-Koinonia-RVC-*`
# precisam estar em `expose_headers` para o navegador poder lê-los.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "tauri://localhost",
        "http://tauri.localhost",
        "https://tauri.localhost",
    ],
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
app.include_router(tasks.router)
app.include_router(transcribe.router)
app.include_router(synthesize.router)


if __name__ == "__main__":
    # Execução direta (``python -m app.main``): sobe o uvicorn com o
    # host e a porta da configuração — é o que honra o API_HOST do
    # .env (padrão 127.0.0.1; 0.0.0.0 escuta na rede local, para o
    # Android na mesma Wi-Fi — change versoes-fedora-android, 4.3).
    # O comando com ``uvicorn app.main:app --host ...`` continua
    # funcionando como antes e tem precedência quando usado.
    import uvicorn

    uvicorn.run(
        app,
        host=settings.host,
        port=settings.port,
        log_level=settings.log_level,
    )


@app.get("/", include_in_schema=False)
def read_root() -> dict[str, str]:
    """Rota raiz informativa; o contrato de saúde é ``GET /health``."""
    return {"service": "koinonia-ai-assistant", "environment": settings.app_env}
