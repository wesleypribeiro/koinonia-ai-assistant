"""Testes do endpoint de transcrição e do serviço de STT.

Todos os testes usam um cliente falso: nenhum chama a Whisper API de
verdade.
"""

from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.services.errors import ProviderError
from app.services.transcription import transcribe_audio, validate_audio

client = TestClient(app)


class _FakeTranscriptions:
    def __init__(self, text: str = "olá, tudo bem") -> None:
        self.text = text
        self.calls: list[dict] = []

    def create(self, *, model: str, file: tuple, language: str) -> SimpleNamespace:
        self.calls.append({"model": model, "file": file, "language": language})
        return SimpleNamespace(text=self.text)


class _FakeAudioClient:
    def __init__(self, text: str = "olá, tudo bem") -> None:
        self.audio = SimpleNamespace(transcriptions=_FakeTranscriptions(text))


def test_transcribe_audio_returns_text_in_portuguese() -> None:
    fake = _FakeAudioClient()
    text = transcribe_audio(
        audio_bytes=b"FAKE-AUDIO", filename="gravacao.webm", client=fake
    )
    assert text == "olá, tudo bem"
    call = fake.audio.transcriptions.calls[0]
    assert call["language"] == "pt"
    assert call["model"] == settings.openai_transcribe_model


def test_validate_audio_rejects_unsupported_format() -> None:
    with pytest.raises(ValueError, match="não suportado"):
        validate_audio(filename="nota.txt", audio_bytes=b"hello")


def test_validate_audio_rejects_empty_file() -> None:
    with pytest.raises(ValueError, match="vazio"):
        validate_audio(filename="gravacao.wav", audio_bytes=b"")


def test_validate_audio_rejects_oversized_file(monkeypatch) -> None:
    monkeypatch.setattr(settings, "max_audio_bytes", 10)
    with pytest.raises(ValueError, match="tamanho máximo"):
        validate_audio(filename="gravacao.wav", audio_bytes=b"x" * 11)


def test_transcribe_audio_raises_provider_error_when_provider_fails() -> None:
    class _FailingTranscriptions:
        def create(self, **kwargs):
            raise RuntimeError("boom")

    fake = SimpleNamespace(audio=SimpleNamespace(transcriptions=_FailingTranscriptions()))
    with pytest.raises(ProviderError, match="transcrição"):
        transcribe_audio(audio_bytes=b"FAKE-AUDIO", filename="a.wav", client=fake)


def test_transcribe_endpoint_returns_text(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.routers.transcribe.transcribe_audio", lambda **kwargs: "olá, tudo bem"
    )
    response = client.post(
        "/transcribe", files={"file": ("gravacao.webm", b"FAKE-AUDIO", "audio/webm")}
    )
    assert response.status_code == 200
    assert response.json() == {"text": "olá, tudo bem", "language": "pt-BR"}


def test_transcribe_endpoint_rejects_invalid_audio() -> None:
    response = client.post(
        "/transcribe", files={"file": ("nota.txt", b"hello", "text/plain")}
    )
    assert response.status_code == 422


def test_transcribe_endpoint_returns_503_when_provider_fails(monkeypatch) -> None:
    def _fail(**kwargs):
        raise ProviderError("indisponível", provider="whisper")

    monkeypatch.setattr("app.routers.transcribe.transcribe_audio", _fail)
    response = client.post(
        "/transcribe", files={"file": ("gravacao.wav", b"FAKE-AUDIO", "audio/wav")}
    )
    assert response.status_code == 503


def test_empty_transcript_is_not_a_provider_outage() -> None:
    with pytest.raises(ValueError, match="Não reconheci fala"):
        transcribe_audio(audio_bytes=b"fake", filename="a.wav", client=_FakeAudioClient(" "))


@pytest.mark.parametrize("status,detail", [(401, "autorização"), (429, "Limite"), (503, "indisponível"), (400, "recusado")])
def test_transcription_does_not_leak_error(status, detail, caplog) -> None:
    from unittest.mock import Mock

    failure = RuntimeError("dado-privado-do-provedor")
    failure.status_code = status
    fake = Mock()
    fake.audio.transcriptions.create.side_effect = failure
    with pytest.raises((ProviderError, ValueError), match=detail) as error:
        transcribe_audio(audio_bytes=b"fake", filename="a.wav", client=fake)
    assert "dado-privado" not in str(error.value) + caplog.text


def test_transcription_uses_bounded_sdk_retries(monkeypatch) -> None:
    from unittest.mock import Mock

    client = Mock()
    client.with_options.return_value = _FakeAudioClient()
    monkeypatch.setattr("app.services.transcription._get_openai_client", lambda: client)
    transcribe_audio(audio_bytes=b"fake", filename="a.wav")
    client.with_options.assert_called_once_with(max_retries=1, timeout=20.0)
