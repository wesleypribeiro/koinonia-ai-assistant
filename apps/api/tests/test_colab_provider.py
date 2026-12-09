"""Testes do provedor RVC no Colab, do fallback e da saúde com dois provedores.

Todos os testes usam transporte HTTP falso: nenhum faz HTTP real nem
exige sessão do Colab, modelo real ou GPU.
"""

import urllib.error
import wave
from io import BytesIO
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.audio_pipeline import process_synthesized_audio
from app.services.errors import ProviderError
from app.services.rvc_params import RVCConversionParams
from app.services.voice_provider import (
    COLAB_PROVIDER_NAME,
    ColabRVCProvider,
    RVCConversionResult,
    build_colab_rvc_provider,
    get_fallback_provider,
    set_default_provider,
    set_fallback_provider,
)

client = TestClient(app)

ENDPOINT_URL = "https://colab.exemplo/convert"


def _make_wav_bytes(frames: int = 1600, value: int = 1000) -> bytes:
    """Gera um WAV 16 kHz mono válido, em memória."""
    buffer = BytesIO()
    with wave.open(buffer, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(16000)
        wav_file.writeframes((value.to_bytes(2, "little", signed=True)) * frames)
    return buffer.getvalue()


INPUT_WAV = _make_wav_bytes()
CONVERTED_WAV = _make_wav_bytes(frames=800, value=2000)


class _FakeResponse:
    """Resposta HTTP falsa com o WAV convertido."""

    def __init__(self, body: bytes = CONVERTED_WAV) -> None:
        self._body = body

    def read(self) -> bytes:
        return self._body

    def __enter__(self) -> "_FakeResponse":
        return self

    def __exit__(self, *args: object) -> None:
        return None


class _FakeUrlopen:
    """Transporte HTTP falso que registra as requisições."""

    def __init__(
        self, *, error: Exception | None = None, body: bytes = CONVERTED_WAV
    ) -> None:
        self.error = error
        self.body = body
        self.requests: list = []
        self.timeouts: list = []

    def __call__(self, request, timeout=None):
        self.requests.append(request)
        self.timeouts.append(timeout)
        if self.error is not None:
            raise self.error
        return _FakeResponse(self.body)


@pytest.fixture(autouse=True)
def _reset_providers() -> None:
    set_default_provider(None)
    set_fallback_provider(None)
    yield
    set_default_provider(None)
    set_fallback_provider(None)


def _colab_provider(urlopen, **kwargs) -> ColabRVCProvider:
    kwargs.setdefault("decode_audio", lambda audio: INPUT_WAV)
    return ColabRVCProvider(
        endpoint_url=ENDPOINT_URL,
        model_name="Eric_Cartman_PTBR",
        urlopen=urlopen,
        **kwargs,
    )


# --- Construção -------------------------------------------------------------


def test_build_colab_without_url_is_unavailable_with_reason() -> None:
    settings = SimpleNamespace(
        rvc_colab_endpoint_url=None,
        rvc_colab_token=None,
        rvc_colab_timeout_seconds=60,
        rvc_colab_model_name=None,
        rvc_params=RVCConversionParams(),
        rvc_segment_seconds=10,
    )
    provider = build_colab_rvc_provider(settings)
    assert provider.name == COLAB_PROVIDER_NAME
    assert provider.is_available is False
    assert "RVC_COLAB_ENDPOINT_URL" in (provider.unavailable_reason or "")


def test_build_colab_with_url_is_available() -> None:
    settings = SimpleNamespace(
        rvc_colab_endpoint_url=ENDPOINT_URL,
        rvc_colab_token=None,
        rvc_colab_timeout_seconds=60,
        rvc_colab_model_name="Eric_Cartman_PTBR",
        rvc_params=RVCConversionParams(),
        rvc_segment_seconds=10,
    )
    provider = build_colab_rvc_provider(settings)
    assert provider.is_available is True
    assert provider.model_name == "Eric_Cartman_PTBR"
    assert provider.unavailable_reason is None


# --- Conversão --------------------------------------------------------------


def test_convert_posts_wav_and_returns_converted_audio() -> None:
    urlopen = _FakeUrlopen()
    provider = _colab_provider(urlopen)
    result = provider.convert(b"FAKE-MP3")
    assert result.audio_bytes == CONVERTED_WAV
    assert result.model_name == "Eric_Cartman_PTBR"
    assert result.segments == 1
    assert result.duration_seconds >= 0
    assert len(urlopen.requests) == 1
    request = urlopen.requests[0]
    assert request.full_url.startswith(ENDPOINT_URL)
    assert "f0_method=rmvpe" in request.full_url
    assert "pitch=0" in request.full_url
    assert request.get_header("Content-type") == "audio/wav"
    assert urlopen.timeouts == [60]


def test_convert_sends_bearer_token_when_configured() -> None:
    urlopen = _FakeUrlopen()
    provider = _colab_provider(urlopen, token="segredo")
    provider.convert(b"FAKE-MP3")
    assert urlopen.requests[0].get_header("Authorization") == "Bearer segredo"


def test_convert_splits_long_audio_into_segments() -> None:
    urlopen = _FakeUrlopen()
    long_wav = _make_wav_bytes(frames=16000 * 25)
    provider = _colab_provider(
        urlopen, decode_audio=lambda audio: long_wav, max_segment_seconds=10
    )
    result = provider.convert(b"FAKE-MP3")
    assert result.segments == 3
    assert len(result.segment_durations_seconds) == 3
    assert len(urlopen.requests) == 3
    for request in urlopen.requests:
        assert request.data is not None
        with wave.open(BytesIO(request.data), "rb") as wav_file:
            assert wav_file.getframerate() == 16000


def test_convert_rejects_empty_audio() -> None:
    provider = _colab_provider(_FakeUrlopen())
    with pytest.raises(ValueError, match="Áudio vazio"):
        provider.convert(b"")


def test_convert_rejects_invalid_params() -> None:
    provider = _colab_provider(_FakeUrlopen())
    with pytest.raises(ValueError, match="f0_method inválido"):
        provider.convert(
            b"FAKE-MP3", RVCConversionParams(f0_method="inexistente")
        )


def test_http_error_marks_provider_unavailable() -> None:
    urlopen = _FakeUrlopen(
        error=urllib.error.HTTPError(ENDPOINT_URL, 500, "Erro", {}, None)
    )
    provider = _colab_provider(urlopen)
    with pytest.raises(ProviderError, match="HTTP 500"):
        provider.convert(b"FAKE-MP3")
    assert provider.is_available is False
    assert "HTTP 500" in (provider.unavailable_reason or "")
    with pytest.raises(ProviderError, match="HTTP 500"):
        provider.convert(b"FAKE-MP3")
    assert len(urlopen.requests) == 1


def test_network_error_marks_provider_unavailable() -> None:
    urlopen = _FakeUrlopen(
        error=urllib.error.URLError("conexão recusada")
    )
    provider = _colab_provider(urlopen)
    with pytest.raises(ProviderError, match="endpoint do Colab"):
        provider.convert(b"FAKE-MP3")
    assert provider.is_available is False


def test_invalid_audio_response_is_provider_error() -> None:
    urlopen = _FakeUrlopen(body="não-é-wav".encode("utf-8"))
    provider = _colab_provider(urlopen)
    with pytest.raises(ProviderError, match="áudio inválido"):
        provider.convert(b"FAKE-MP3")
    assert provider.is_available is False


# --- Fallback no pipeline ----------------------------------------------------


class _FailingProvider:
    """Provedor falso que sempre falha na conversão."""

    def __init__(self, name: str) -> None:
        self.name = name

    @property
    def is_available(self) -> bool:
        return True

    @property
    def unavailable_reason(self) -> str | None:
        return None

    @property
    def model_name(self) -> str | None:
        return "Modelo-Falso"

    def convert(self, audio_bytes, params=None):
        raise ProviderError(
            f"Falha em {self.name}.", provider=self.name
        )

    def unload(self) -> None:
        return None


class _WorkingProvider:
    """Provedor falso que sempre 'converte'."""

    def __init__(self, name: str) -> None:
        self.name = name

    @property
    def is_available(self) -> bool:
        return True

    @property
    def unavailable_reason(self) -> str | None:
        return None

    @property
    def model_name(self) -> str | None:
        return "Modelo-Falso"

    def convert(self, audio_bytes, params=None):
        return RVCConversionResult(
            audio_bytes=CONVERTED_WAV,
            duration_seconds=0.5,
            model_name="Modelo-Falso",
        )

    def unload(self) -> None:
        return None


def test_pipeline_falls_back_when_primary_fails() -> None:
    result = process_synthesized_audio(
        b"FAKE-MP3",
        provider=_FailingProvider("rvc-colab"),
        fallback=_WorkingProvider("rvc-local"),
    )
    assert result.rvc_status == "converted"
    assert result.audio_bytes == CONVERTED_WAV


def test_pipeline_returns_original_when_both_providers_fail() -> None:
    result = process_synthesized_audio(
        b"FAKE-MP3",
        provider=_FailingProvider("rvc-colab"),
        fallback=_FailingProvider("rvc-local"),
    )
    assert result.rvc_status == "unavailable"
    assert result.audio_bytes == b"FAKE-MP3"
    assert "rvc-local" in (result.rvc_detail or "")


def test_pipeline_uses_fallback_when_primary_unavailable() -> None:
    primary = ColabRVCProvider(
        unavailable_reason="Endpoint do Colab não configurado."
    )
    result = process_synthesized_audio(
        b"FAKE-MP3",
        provider=primary,
        fallback=_WorkingProvider("rvc-local"),
    )
    assert result.rvc_status == "converted"
    assert result.audio_bytes == CONVERTED_WAV


def test_pipeline_registers_fallback_provider() -> None:
    fallback = _WorkingProvider("rvc-local")
    set_fallback_provider(fallback)
    assert get_fallback_provider() is fallback


# --- Saúde com dois provedores ----------------------------------------------


def _health_provider(name, available, model, reason=None):
    return SimpleNamespace(
        name=name,
        is_available=available,
        unavailable_reason=reason,
        model_name=model,
    )


def test_health_reports_colab_as_active_provider() -> None:
    set_default_provider(
        _health_provider("rvc-colab", True, "Eric_Cartman_PTBR")
    )
    set_fallback_provider(_health_provider("rvc-local", True, "Modelo"))
    body = client.get("/health").json()
    assert body["rvc"]["provider"] == "rvc-colab"
    assert body["rvc"]["model"] == "Eric_Cartman_PTBR"
    assert body["rvc"]["available"] is True
    assert body["rvc"]["fallback_reason"] is None


def test_health_reports_fallback_reason_when_colab_down() -> None:
    set_default_provider(
        _health_provider(
            "rvc-colab",
            False,
            None,
            "Endpoint do Colab não configurado.",
        )
    )
    set_fallback_provider(_health_provider("rvc-local", True, "Modelo"))
    body = client.get("/health").json()
    assert body["rvc"]["provider"] == "rvc-local"
    assert body["rvc"]["model"] == "Modelo"
    assert body["rvc"]["available"] is True
    assert body["rvc"]["fallback_reason"] is not None
    assert "rvc-colab" in body["rvc"]["fallback_reason"]
    assert "Endpoint do Colab" in body["rvc"]["fallback_reason"]


def test_health_reports_unavailable_when_both_providers_down() -> None:
    set_default_provider(
        _health_provider("rvc-colab", False, None, "Colab fora do ar.")
    )
    set_fallback_provider(
        _health_provider("rvc-local", False, None, "Modelo não configurado.")
    )
    body = client.get("/health").json()
    assert body["rvc"]["available"] is False
    assert body["rvc"]["provider"] is None
    assert body["rvc"]["model"] is None
    assert body["rvc"]["reason"] == "Colab fora do ar."
    assert body["rvc"]["fallback_reason"] is None
