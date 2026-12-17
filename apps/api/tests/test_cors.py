"""Testes do CORS do backend para o frontend local.

Sem o `CORSMiddleware`, o navegador descarta as respostas do backend
mesmo com HTTP 200: na verificação da `jarvis-interface`, o uvicorn
registrava `GET /health 200 OK`, mas a interface mostrava
"Backend indisponível".
"""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

FRONTEND_ORIGIN = "http://localhost:3000"

RVC_HEADERS = (
    "X-Koinonia-RVC",
    "X-Koinonia-RVC-Segments",
    "X-Koinonia-RVC-Seconds",
)


def test_preflight_responde_com_allow_origin_do_frontend() -> None:
    response = client.options(
        "/health",
        headers={
            "Origin": FRONTEND_ORIGIN,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == FRONTEND_ORIGIN


def test_get_com_origin_do_frontend_recebe_allow_origin() -> None:
    response = client.get("/health", headers={"Origin": FRONTEND_ORIGIN})
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == FRONTEND_ORIGIN


def test_cabecalhos_rvc_estao_expostos_para_o_frontend() -> None:
    """O navegador só lê os `X-Koinonia-RVC-*` se estiverem expostos."""
    response = client.get("/health", headers={"Origin": FRONTEND_ORIGIN})
    exposed = response.headers["access-control-expose-headers"].lower()
    for header in RVC_HEADERS:
        assert header.lower() in exposed


def test_origem_nao_listada_nao_recebe_allow_origin() -> None:
    response = client.get(
        "/health", headers={"Origin": "http://localhost:4000"}
    )
    assert "access-control-allow-origin" not in response.headers


# Origens do aplicativo Tauri (change versoes-fedora-android): o app
# web dentro do shell busca a partir de `tauri://localhost` no desktop
# Linux/macOS e de `http://tauri.localhost` na webview do Android
# (padrão do Tauri 2; `https://` só com `useHttpsScheme`). Sem elas na
# lista, o navegador bloquearia as respostas mesmo com HTTP 200.
TAURI_ORIGINS = (
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost",
)


def test_preflight_responde_com_allow_origin_do_tauri() -> None:
    for origin in TAURI_ORIGINS:
        response = client.options(
            "/health",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == origin


def test_get_com_origem_do_tauri_recebe_allow_origin() -> None:
    for origin in TAURI_ORIGINS:
        response = client.get("/health", headers={"Origin": origin})
        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == origin
