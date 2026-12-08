"""Testes da conversão RVC segmentada.

Todos os testes usam WAVs gerados em memória e backends falsos:
nenhum exige o modelo real, a instalação do Applio, uma GPU ou o
ffmpeg.
"""

import wave
from io import BytesIO
from pathlib import Path

import pytest

from app.services.audio_segments import concatenate_wav, split_wav
from app.services.rvc_engine import PersistentRVCEngine
from app.services.rvc_params import RVCConversionParams
from app.services.voice_provider import LocalRVCProvider

SAMPLE_RATE = 16000


def _make_wav_bytes(frames: int, value: int = 1000) -> bytes:
    """Gera um WAV 16 kHz mono válido, em memória."""
    buffer = BytesIO()
    with wave.open(buffer, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(SAMPLE_RATE)
        wav_file.writeframes(
            (value.to_bytes(2, "little", signed=True)) * frames
        )
    return buffer.getvalue()


def _wav_frames(wav_bytes: bytes) -> int:
    with wave.open(BytesIO(wav_bytes), "rb") as wav_file:
        return wav_file.getnframes()


CONVERTED_WAV = _make_wav_bytes(frames=800, value=2000)


class _FakeBackend:
    """Backend falso que 'converte' devolvendo outro WAV válido."""

    def __init__(self) -> None:
        self.convert_calls = 0
        self._loaded = False

    @property
    def is_loaded(self) -> bool:
        return self._loaded

    def load(self, model_path: str, index_path: str) -> None:
        self._loaded = True

    def convert_wav(
        self, wav_bytes: bytes, params: RVCConversionParams
    ) -> bytes:
        self.convert_calls += 1
        return CONVERTED_WAV

    def unload(self) -> None:
        self._loaded = False


@pytest.fixture()
def _model_files(tmp_path: Path) -> tuple[str, str]:
    model = tmp_path / "modelo.pth"
    index = tmp_path / "modelo.index"
    model.write_bytes(b"fake-pth")
    index.write_bytes(b"fake-index")
    return str(model), str(index)


# --- Divisão e concatenação --------------------------------------------------


def test_split_wav_keeps_short_audio_in_one_segment() -> None:
    wav = _make_wav_bytes(frames=SAMPLE_RATE * 5, value=1000)
    segments = split_wav(wav, max_seconds=10)
    assert len(segments) == 1
    assert segments[0] == wav


def test_split_wav_divides_long_audio_into_bounded_segments() -> None:
    wav = _make_wav_bytes(frames=SAMPLE_RATE * 25, value=1000)
    segments = split_wav(wav, max_seconds=10)
    assert len(segments) == 3
    assert _wav_frames(segments[0]) == SAMPLE_RATE * 10
    assert _wav_frames(segments[1]) == SAMPLE_RATE * 10
    assert _wav_frames(segments[2]) == SAMPLE_RATE * 5


def test_split_wav_rejects_non_positive_limit() -> None:
    wav = _make_wav_bytes(frames=1600)
    with pytest.raises(ValueError, match="maior que zero"):
        split_wav(wav, max_seconds=0)


def test_concatenate_wav_returns_single_segment_unchanged() -> None:
    wav = _make_wav_bytes(frames=1600)
    assert concatenate_wav([wav]) == wav


def test_concatenate_wav_joins_segments_in_order() -> None:
    first = _make_wav_bytes(frames=1600, value=1000)
    second = _make_wav_bytes(frames=800, value=2000)
    joined = concatenate_wav([first, second])
    assert _wav_frames(joined) == 2400
    assert concatenate_wav(split_wav(joined, max_seconds=10)) == joined


def test_concatenate_wav_rejects_mismatched_params() -> None:
    mono = _make_wav_bytes(frames=1600)
    buffer = BytesIO()
    with wave.open(buffer, "wb") as wav_file:
        wav_file.setnchannels(2)
        wav_file.setsampwidth(2)
        wav_file.setframerate(SAMPLE_RATE)
        wav_file.writeframes(b"\x00\x00" * 3200)
    with pytest.raises(ValueError, match="parâmetros"):
        concatenate_wav([mono, buffer.getvalue()])


def test_concatenate_wav_rejects_empty_list() -> None:
    with pytest.raises(ValueError, match="Nenhum segmento"):
        concatenate_wav([])


# --- Segmentação no motor ----------------------------------------------------


def test_engine_converts_long_audio_in_segments(_model_files) -> None:
    model_path, index_path = _model_files
    long_wav = _make_wav_bytes(frames=SAMPLE_RATE * 25, value=1000)
    backend = _FakeBackend()
    engine = PersistentRVCEngine(
        model_path=model_path,
        index_path=index_path,
        backend=backend,
        decode_audio=lambda audio: long_wav,
        max_segment_seconds=10,
    )
    engine.load()
    result = engine.convert(b"FAKE-MP3", RVCConversionParams())
    assert result.segments == 3
    assert len(result.segment_durations_seconds) == 3
    assert all(d >= 0 for d in result.segment_durations_seconds)
    assert backend.convert_calls == 3
    assert _wav_frames(result.audio_bytes) == 3 * 800
    assert result.media_type == "audio/wav"


def test_engine_converts_short_audio_in_one_segment(_model_files) -> None:
    model_path, index_path = _model_files
    short_wav = _make_wav_bytes(frames=SAMPLE_RATE * 5, value=1000)
    backend = _FakeBackend()
    engine = PersistentRVCEngine(
        model_path=model_path,
        index_path=index_path,
        backend=backend,
        decode_audio=lambda audio: short_wav,
        max_segment_seconds=10,
    )
    engine.load()
    result = engine.convert(b"FAKE-MP3", RVCConversionParams())
    assert result.segments == 1
    assert len(result.segment_durations_seconds) == 1
    # Um único segmento devolve os bytes convertidos sem alteração.
    assert result.audio_bytes == CONVERTED_WAV


def test_engine_rejects_non_positive_segment_limit(_model_files) -> None:
    model_path, index_path = _model_files
    with pytest.raises(ValueError, match="maior que zero"):
        PersistentRVCEngine(
            model_path=model_path,
            index_path=index_path,
            backend=_FakeBackend(),
            max_segment_seconds=0,
        )


def test_provider_convert_reports_segments(_model_files) -> None:
    model_path, index_path = _model_files
    long_wav = _make_wav_bytes(frames=SAMPLE_RATE * 25, value=1000)
    engine = PersistentRVCEngine(
        model_path=model_path,
        index_path=index_path,
        backend=_FakeBackend(),
        decode_audio=lambda audio: long_wav,
        max_segment_seconds=10,
    )
    engine.load()
    provider = LocalRVCProvider(engine=engine)
    result = provider.convert(b"FAKE-MP3")
    assert result.segments == 3
    assert len(result.segment_durations_seconds) == 3
    assert result.duration_seconds >= sum(result.segment_durations_seconds)
