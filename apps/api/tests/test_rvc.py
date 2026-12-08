"""Testes do provedor RVC local e do motor persistente.

Todos os testes usam backends falsos: nenhum exige o modelo real, a
instalação do Applio, uma GPU ou o ffmpeg.
"""

import asyncio
import os
import threading
import wave
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.audio_pipeline import process_synthesized_audio
from app.services.errors import ProviderError
from app.services.rvc_engine import (
    ApplioInferenceBackend,
    PersistentRVCEngine,
)
from app.services.rvc_params import RVCConversionParams
from app.services.voice_provider import (
    LocalRVCProvider,
    build_local_rvc_provider,
    get_default_provider,
    set_default_provider,
)

client = TestClient(app)


def _make_wav_bytes(frames: int = 1600, value: int = 1000) -> bytes:
    """Gera um WAV 16 kHz mono válido, em memória."""
    buffer = BytesIO()
    with wave.open(buffer, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(16000)
        wav_file.writeframes(b"\x00\x00" * 0 + (value.to_bytes(2, "little", signed=True)) * frames)
    return buffer.getvalue()


CONVERTED_WAV = _make_wav_bytes(frames=800, value=2000)


class _FakeBackend:
    """Backend falso que 'converte' devolvendo outro WAV válido."""

    def __init__(self) -> None:
        self.load_calls = 0
        self.convert_calls = 0
        self.convert_thread_ids: list[int] = []
        self.unloaded = False
        self._loaded = False

    @property
    def is_loaded(self) -> bool:
        return self._loaded

    def load(self, model_path: str, index_path: str) -> None:
        self.load_calls += 1
        self._loaded = True

    def convert_wav(
        self, wav_bytes: bytes, params: RVCConversionParams
    ) -> bytes:
        self.convert_calls += 1
        self.convert_thread_ids.append(threading.get_ident())
        return CONVERTED_WAV

    def unload(self) -> None:
        self._loaded = False
        self.unloaded = True


@pytest.fixture()
def _model_files(tmp_path: Path) -> tuple[str, str]:
    model = tmp_path / "modelo.pth"
    index = tmp_path / "modelo.index"
    model.write_bytes(b"fake-pth")
    index.write_bytes(b"fake-index")
    return str(model), str(index)


@pytest.fixture()
def _engine(_model_files) -> PersistentRVCEngine:
    model_path, index_path = _model_files
    engine = PersistentRVCEngine(
        model_path=model_path,
        index_path=index_path,
        backend=_FakeBackend(),
        decode_audio=lambda audio: _make_wav_bytes(),
    )
    engine.load()
    return engine


@pytest.fixture(autouse=True)
def _reset_default_provider() -> None:
    set_default_provider(None)
    yield
    set_default_provider(None)


# --- Parâmetros de conversão -------------------------------------------------


def test_rvc_params_defaults_are_valid() -> None:
    RVCConversionParams().validate()


@pytest.mark.parametrize(
    "field,value",
    [
        ("f0_method", "inexistente"),
        ("pitch_shift", 13),
        ("pitch_shift", -13),
        ("index_rate", 1.5),
        ("rms_mix_rate", -0.1),
        ("protect", 0.6),
        ("filter_radius", 8),
    ],
)
def test_rvc_params_reject_invalid_values(field: str, value) -> None:
    params = RVCConversionParams(**{field: value})
    with pytest.raises(ValueError, match=field):
        params.validate()


def test_rvc_params_accept_boundary_values() -> None:
    RVCConversionParams(
        pitch_shift=-12,
        index_rate=0.0,
        rms_mix_rate=0.0,
        protect=0.0,
        filter_radius=0,
    ).validate()
    RVCConversionParams(
        pitch_shift=12,
        index_rate=1.0,
        rms_mix_rate=1.0,
        protect=0.5,
        filter_radius=7,
    ).validate()


# --- Motor persistente -------------------------------------------------------


def test_engine_rejects_missing_model_file(tmp_path: Path) -> None:
    index = tmp_path / "modelo.index"
    index.write_bytes(b"fake-index")
    with pytest.raises(FileNotFoundError, match="nao-encontrado.pth"):
        PersistentRVCEngine(
            model_path=str(tmp_path / "nao-encontrado.pth"),
            index_path=str(index),
            backend=_FakeBackend(),
        )


def test_engine_rejects_missing_index_file(tmp_path: Path) -> None:
    model = tmp_path / "modelo.pth"
    model.write_bytes(b"fake-pth")
    with pytest.raises(FileNotFoundError, match="nao-encontrado.index"):
        PersistentRVCEngine(
            model_path=str(model),
            index_path=str(tmp_path / "nao-encontrado.index"),
            backend=_FakeBackend(),
        )


def test_engine_load_is_idempotent_and_reused(_engine, _model_files) -> None:
    backend = _engine._backend
    assert isinstance(backend, _FakeBackend)
    _engine.load()
    _engine.load()
    assert _engine.load_count == 1
    assert backend.load_calls == 1
    result_one = _engine.convert(b"FAKE-MP3", RVCConversionParams())
    result_two = _engine.convert(b"FAKE-MP3", RVCConversionParams())
    assert result_one.audio_bytes == CONVERTED_WAV
    assert result_two.audio_bytes == CONVERTED_WAV
    assert backend.convert_calls == 2
    assert _engine.conversion_count == 2
    assert _engine.last_conversion_duration_seconds is not None
    assert _engine.last_conversion_duration_seconds >= 0


def test_engine_rejects_empty_audio(_engine) -> None:
    backend = _engine._backend
    assert isinstance(backend, _FakeBackend)
    with pytest.raises(ValueError, match="vazio"):
        _engine.convert(b"", RVCConversionParams())
    assert backend.convert_calls == 0


def test_engine_rejects_invalid_wav_output(_model_files) -> None:
    class _BadBackend(_FakeBackend):
        def convert_wav(self, wav_bytes, params):
            self.convert_calls += 1
            return b"isto-nao-e-wav"

    model_path, index_path = _model_files
    engine = PersistentRVCEngine(
        model_path=model_path,
        index_path=index_path,
        backend=_BadBackend(),
        decode_audio=lambda audio: _make_wav_bytes(),
    )
    engine.load()
    with pytest.raises(ProviderError, match="formato inválido"):
        engine.convert(b"FAKE-MP3", RVCConversionParams())


def test_engine_convert_async_runs_off_event_loop(_engine) -> None:
    backend = _engine._backend
    assert isinstance(backend, _FakeBackend)
    result = asyncio.run(
        _engine.convert_async(b"FAKE-MP3", RVCConversionParams())
    )
    assert result.audio_bytes == CONVERTED_WAV
    assert backend.convert_thread_ids
    assert backend.convert_thread_ids[0] != threading.get_ident()


def test_engine_unload_marks_not_loaded(_engine) -> None:
    _engine.unload()
    assert not _engine.is_loaded
    with pytest.raises(ProviderError, match="não carregado"):
        _engine.convert(b"FAKE-MP3", RVCConversionParams())


# --- Provedor local ----------------------------------------------------------


def test_provider_unavailable_without_model_config() -> None:
    settings = SimpleNamespace(
        rvc_model_path=None, rvc_index_path=None, rvc_applio_path=None
    )
    provider = build_local_rvc_provider(settings)
    assert not provider.is_available
    assert provider.unavailable_reason is not None
    assert "RVC_MODEL_PATH" in provider.unavailable_reason
    with pytest.raises(ProviderError, match="não configurado"):
        provider.convert(b"FAKE-MP3")


def test_provider_unavailable_with_missing_model_file(tmp_path: Path) -> None:
    settings = SimpleNamespace(
        rvc_model_path=str(tmp_path / "ausente.pth"),
        rvc_index_path=str(tmp_path / "ausente.index"),
        rvc_applio_path=None,
    )
    provider = build_local_rvc_provider(settings)
    assert not provider.is_available
    assert provider.unavailable_reason is not None
    assert "ausente.pth" in provider.unavailable_reason


def test_provider_converts_and_records_duration(_engine) -> None:
    provider = LocalRVCProvider(engine=_engine)
    assert provider.is_available
    result = provider.convert(b"FAKE-MP3")
    assert result.audio_bytes == CONVERTED_WAV
    assert result.media_type == "audio/wav"
    assert result.duration_seconds >= 0
    assert result.model_name == "modelo"


def test_provider_rejects_invalid_param_without_converting(_engine) -> None:
    backend = _engine._backend
    assert isinstance(backend, _FakeBackend)
    provider = LocalRVCProvider(engine=_engine)
    with pytest.raises(ValueError, match="pitch_shift"):
        provider.convert(
            b"FAKE-MP3", RVCConversionParams(pitch_shift=99)
        )
    assert backend.convert_calls == 0


def test_provider_rejects_empty_audio(_engine) -> None:
    provider = LocalRVCProvider(engine=_engine)
    with pytest.raises(ValueError, match="vazio"):
        provider.convert(b"")


# --- Adaptador do Applio -----------------------------------------------------


def _write_fake_applio(tmp_path: Path, infer_source: str) -> str:
    infer_dir = tmp_path / "rvc" / "infer"
    infer_dir.mkdir(parents=True)
    (infer_dir / "infer.py").write_text(infer_source, encoding="utf-8")
    return str(tmp_path)


_FAKE_INFER = '''
class VoiceConverter:
    def __init__(self):
        self.preloaded = []
        self.calls = []

    def get_vc(self, weight_root, sid):
        self.preloaded.append(weight_root)

    def convert_audio(self, audio_input_path, audio_output_path,
                      model_path, index_path, pitch=0,
                      f0_method="rmvpe", index_rate=0.75,
                      volume_envelope=1, protect=0.5,
                      filter_radius=3, export_format="WAV", **kwargs):
        self.calls.append({
            "pitch": pitch, "f0_method": f0_method,
            "index_rate": index_rate,
            "volume_envelope": volume_envelope, "protect": protect,
            "filter_radius": filter_radius,
            "export_format": export_format,
        })
        with open(audio_input_path, "rb") as source:
            data = source.read()
        with open(audio_output_path, "wb") as target:
            target.write(data)
'''


# Imita a versão instalada no Fedora: sem ``filter_radius`` e sem
# ``**kwargs`` — passar o parâmetro levantaria TypeError.
_FAKE_INFER_WITHOUT_FILTER_RADIUS = '''
class VoiceConverter:
    def __init__(self):
        self.preloaded = []
        self.calls = []

    def get_vc(self, weight_root, sid):
        self.preloaded.append(weight_root)

    def convert_audio(self, audio_input_path, audio_output_path,
                      model_path, index_path, pitch=0,
                      f0_method="rmvpe", index_rate=0.75,
                      volume_envelope=1, protect=0.5,
                      export_format="WAV"):
        self.calls.append({"export_format": export_format})
        with open(audio_input_path, "rb") as source:
            data = source.read()
        with open(audio_output_path, "wb") as target:
            target.write(data)
'''


def test_applio_backend_loads_and_converts(tmp_path: Path, _model_files) -> None:
    applio_path = _write_fake_applio(tmp_path, _FAKE_INFER)
    model_path, index_path = _model_files
    backend = ApplioInferenceBackend(applio_path)
    backend.load(model_path, index_path)
    assert backend.is_loaded
    converted = backend.convert_wav(
        _make_wav_bytes(), RVCConversionParams()
    )
    assert converted == _make_wav_bytes()
    assert backend._converter.calls == [
        {
            "pitch": 0,
            "f0_method": "rmvpe",
            "index_rate": 0.75,
            "volume_envelope": 1,
            "protect": 0.5,
            "filter_radius": 3,
            "export_format": "WAV",
        }
    ]
    backend.unload()
    assert not backend.is_loaded


def test_applio_backend_skips_filter_radius_when_unsupported(
    tmp_path: Path, _model_files
) -> None:
    """Versão instalada sem filter_radius: a conversão não o passa."""
    applio_path = _write_fake_applio(
        tmp_path, _FAKE_INFER_WITHOUT_FILTER_RADIUS
    )
    model_path, index_path = _model_files
    backend = ApplioInferenceBackend(applio_path)
    backend.load(model_path, index_path)
    converted = backend.convert_wav(
        _make_wav_bytes(), RVCConversionParams()
    )
    assert converted == _make_wav_bytes()
    assert backend._converter.calls == [{"export_format": "WAV"}]


# Imita o VoiceConverter real, que lê ``rvc/configs/48000.json`` por
# caminho relativo: registra o diretório de trabalho na instanciação
# e na conversão, para provar que o adaptador roda a partir do Applio.
_FAKE_INFER_RECORDING_CWD = '''
import os


class VoiceConverter:
    def __init__(self):
        self.init_cwd = os.getcwd()
        self.convert_cwds = []

    def get_vc(self, weight_root, sid):
        pass

    def convert_audio(self, audio_input_path, audio_output_path,
                      model_path, index_path, pitch=0,
                      f0_method="rmvpe", index_rate=0.75,
                      volume_envelope=1, protect=0.5,
                      export_format="WAV"):
        self.convert_cwds.append(os.getcwd())
        with open(audio_input_path, "rb") as source:
            data = source.read()
        with open(audio_output_path, "wb") as target:
            target.write(data)
'''


def test_applio_backend_runs_from_applio_directory(
    tmp_path: Path, _model_files
) -> None:
    """Sem o diretório de trabalho no Applio, a instanciação falha com
    ``No such file or directory: 'rvc/configs/48000.json'`` (Fedora,
    2026-12-08); o adaptador precisa trocar o cwd e restaurá-lo."""
    applio_path = _write_fake_applio(tmp_path, _FAKE_INFER_RECORDING_CWD)
    model_path, index_path = _model_files
    previous_cwd = os.getcwd()
    backend = ApplioInferenceBackend(applio_path)
    backend.load(model_path, index_path)
    assert backend._converter.init_cwd == applio_path
    assert os.getcwd() == previous_cwd
    backend.convert_wav(_make_wav_bytes(), RVCConversionParams())
    assert backend._converter.convert_cwds == [applio_path]
    assert os.getcwd() == previous_cwd


# Mesmo conversor falso do teste anterior, mas com a conversão
# falhando: o diretório anterior precisa ser restaurado também
# quando a operação falha (cenário da spec).
_FAKE_INFER_FAILING_CONVERT = '''
import os


class VoiceConverter:
    def __init__(self):
        self.init_cwd = os.getcwd()

    def get_vc(self, weight_root, sid):
        pass

    def convert_audio(self, audio_input_path, audio_output_path,
                      model_path, index_path, pitch=0,
                      f0_method="rmvpe", index_rate=0.75,
                      volume_envelope=1, protect=0.5,
                      export_format="WAV"):
        raise RuntimeError("falha simulada na conversão")
'''


def test_applio_backend_restores_cwd_when_conversion_fails(
    tmp_path: Path, _model_files
) -> None:
    """O diretório anterior é restaurado mesmo quando a conversão
    falha — sem isso o processo ficaria 'preso' no diretório do
    Applio após um erro."""
    applio_path = _write_fake_applio(tmp_path, _FAKE_INFER_FAILING_CONVERT)
    model_path, index_path = _model_files
    previous_cwd = os.getcwd()
    backend = ApplioInferenceBackend(applio_path)
    backend.load(model_path, index_path)
    with pytest.raises(ProviderError, match="conversão RVC no Applio falhou"):
        backend.convert_wav(_make_wav_bytes(), RVCConversionParams())
    assert os.getcwd() == previous_cwd


def test_applio_backend_rejects_missing_applio_path() -> None:
    with pytest.raises(ProviderError, match="RVC_APPLIO_PATH"):
        ApplioInferenceBackend(None)


def test_applio_backend_rejects_missing_infer_module(
    tmp_path: Path, _model_files
) -> None:
    model_path, index_path = _model_files
    backend = ApplioInferenceBackend(str(tmp_path))
    with pytest.raises(ProviderError, match="rvc/infer/infer.py"):
        backend.load(model_path, index_path)


def test_applio_backend_rejects_incompatible_entrypoint(
    tmp_path: Path, _model_files
) -> None:
    applio_path = _write_fake_applio(
        tmp_path,
        "class OutraCoisa:\n    pass\n",
    )
    model_path, index_path = _model_files
    backend = ApplioInferenceBackend(applio_path)
    with pytest.raises(ProviderError, match="VoiceConverter"):
        backend.load(model_path, index_path)


def test_applio_backend_rejects_wrong_convert_signature(
    tmp_path: Path, _model_files
) -> None:
    applio_path = _write_fake_applio(
        tmp_path,
        "class VoiceConverter:\n"
        "    def convert_audio(self, audio_input_path):\n"
        "        pass\n",
    )
    model_path, index_path = _model_files
    backend = ApplioInferenceBackend(applio_path)
    with pytest.raises(ProviderError, match="model_path"):
        backend.load(model_path, index_path)


# --- Pipeline e síntese ------------------------------------------------------


def test_pipeline_keeps_original_audio_when_provider_unavailable() -> None:
    settings = SimpleNamespace(
        rvc_model_path=None, rvc_index_path=None, rvc_applio_path=None
    )
    provider = build_local_rvc_provider(settings)
    result = process_synthesized_audio(b"FAKE-MP3", provider=provider)
    assert result.audio_bytes == b"FAKE-MP3"
    assert result.rvc_status == "unavailable"
    assert result.rvc_detail is not None
    assert result.media_type == "audio/mpeg"


def test_pipeline_converts_when_provider_available(_engine) -> None:
    provider = LocalRVCProvider(engine=_engine)
    result = process_synthesized_audio(b"FAKE-MP3", provider=provider)
    assert result.audio_bytes == CONVERTED_WAV
    assert result.rvc_status == "converted"
    assert result.media_type == "audio/wav"


def test_pipeline_keeps_original_audio_when_provider_fails() -> None:
    class _FailingProvider:
        name = "rvc-local"
        is_available = True
        unavailable_reason = None

        def convert(self, audio_bytes, params=None):
            raise ProviderError("falha simulada", provider="rvc-local")

    result = process_synthesized_audio(
        b"FAKE-MP3", provider=_FailingProvider()
    )
    assert result.audio_bytes == b"FAKE-MP3"
    assert result.rvc_status == "unavailable"
    assert result.rvc_detail == "falha simulada"


class _FakeCommunicate:
    """Falso de ``edge_tts.Communicate`` que grava bytes fictícios."""

    def __init__(self, text: str, voice: str) -> None:
        pass

    def save_sync(self, path: str) -> None:
        with open(path, "wb") as audio_file:
            audio_file.write(b"FAKE-MP3")


def test_synthesize_endpoint_converts_with_rvc(monkeypatch, _engine) -> None:
    monkeypatch.setattr(
        "app.services.speech.edge_tts.Communicate", _FakeCommunicate
    )
    set_default_provider(LocalRVCProvider(engine=_engine))
    response = client.post("/synthesize", json={"text": "Olá"})
    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/wav"
    assert response.headers["x-koinonia-rvc"] == "converted"
    assert response.content == CONVERTED_WAV


def test_synthesize_endpoint_without_rvc_keeps_original(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.services.speech.edge_tts.Communicate", _FakeCommunicate
    )
    response = client.post("/synthesize", json={"text": "Olá"})
    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/mpeg"
    assert response.headers["x-koinonia-rvc"] == "disabled"
    assert response.content == b"FAKE-MP3"


def test_health_reports_rvc_unavailable_without_model() -> None:
    assert get_default_provider() is None
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["rvc"]["available"] is False
    assert "não configurado" in body["rvc"]["reason"]
