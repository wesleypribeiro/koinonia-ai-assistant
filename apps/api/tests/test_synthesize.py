"""Testes do endpoint de síntese, do serviço de TTS e do pipeline.

Todos os testes usam um comunicador falso: nenhum chama o Edge TTS de
verdade.
"""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.audio_pipeline import process_synthesized_audio
from app.services.errors import ProviderError
from app.services.speech import synthesize_speech

client = TestClient(app)


class _FakeCommunicate:
    """Falso de ``edge_tts.Communicate`` que grava bytes fictícios."""

    instances: list["_FakeCommunicate"] = []

    def __init__(self, text: str, voice: str) -> None:
        self.text = text
        self.voice = voice
        _FakeCommunicate.instances.append(self)

    def save_sync(self, path: str) -> None:
        with open(path, "wb") as audio_file:
            audio_file.write(b"FAKE-MP3")


@pytest.fixture(autouse=True)
def _reset_fake() -> None:
    _FakeCommunicate.instances.clear()


def test_audio_pipeline_returns_audio_unchanged() -> None:
    """Ponto de extensão do RVC: sem provedor, devolve o áudio original."""
    audio = b"\x00\x01\x02FAKE-MP3"
    result = process_synthesized_audio(audio)
    assert result.audio_bytes == audio
    assert result.rvc_status == "disabled"
    assert result.media_type == "audio/mpeg"


def test_synthesize_speech_uses_configured_voice(monkeypatch) -> None:
    monkeypatch.setattr("app.services.speech.edge_tts.Communicate", _FakeCommunicate)
    result = synthesize_speech(text="Olá, tudo bem?")
    assert result.audio_bytes == b"FAKE-MP3"
    assert result.rvc_status == "disabled"
    assert result.media_type == "audio/mpeg"
    assert _FakeCommunicate.instances[0].voice == "pt-BR-FranciscaNeural"
    assert _FakeCommunicate.instances[0].text == "Olá, tudo bem?"


def test_synthesize_speech_raises_provider_error_when_tts_fails(monkeypatch) -> None:
    class _FailingCommunicate:
        def __init__(self, *args, **kwargs) -> None:
            pass

        def save_sync(self, path: str) -> None:
            raise RuntimeError("boom")

    monkeypatch.setattr("app.services.speech.edge_tts.Communicate", _FailingCommunicate)
    with pytest.raises(ProviderError, match="síntese de fala") as failure:
        synthesize_speech(text="Olá")
    assert "boom" not in str(failure.value)


def test_synthesize_endpoint_returns_audio(monkeypatch) -> None:
    from app.services.speech import SynthesisResult

    monkeypatch.setattr(
        "app.routers.synthesize.synthesize_speech",
        lambda **kwargs: SynthesisResult(
            audio_bytes=b"FAKE-MP3", rvc_status="disabled"
        ),
    )
    response = client.post("/synthesize", json={"text": "Olá, tudo bem?"})
    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/mpeg"
    assert response.headers["x-koinonia-rvc"] == "disabled"
    assert response.content == b"FAKE-MP3"


def test_synthesize_endpoint_reports_segments_and_duration(monkeypatch) -> None:
    """Conversão segmentada: os cabeçalhos informam os trechos e a duração."""
    from app.services.speech import SynthesisResult

    monkeypatch.setattr(
        "app.routers.synthesize.synthesize_speech",
        lambda **kwargs: SynthesisResult(
            audio_bytes=b"FAKE-WAV",
            rvc_status="converted",
            media_type="audio/wav",
            segments=3,
            segment_durations_seconds=(0.5, 0.6, 0.4),
            total_rvc_seconds=1.5,
        ),
    )
    response = client.post("/synthesize", json={"text": "Olá, tudo bem?"})
    assert response.status_code == 200
    assert response.headers["x-koinonia-rvc"] == "converted"
    assert response.headers["x-koinonia-rvc-segments"] == "3"
    assert response.headers["x-koinonia-rvc-seconds"] == "1.50"


def test_synthesize_endpoint_returns_503_when_provider_fails(monkeypatch) -> None:
    def _fail(**kwargs):
        raise ProviderError("indisponível", provider="edge-tts")

    monkeypatch.setattr("app.routers.synthesize.synthesize_speech", _fail)
    response = client.post("/synthesize", json={"text": "Olá"})
    assert response.status_code == 503


def test_synthesize_endpoint_rejects_empty_text() -> None:
    response = client.post("/synthesize", json={"text": ""})
    assert response.status_code == 422
