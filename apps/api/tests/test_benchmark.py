"""Testes do script de benchmark (``apps/api/scripts/benchmark_synthesize.py``).

O script é carregado por caminho (importlib), sem empacotá-lo. O HTTP
e o relógio são falsos: nenhum teste faz requisição real nem chama
OpenAI, Whisper, Edge TTS ou Applio.
"""

import importlib.util
import io
import json
import urllib.error
from pathlib import Path

import pytest

SCRIPT_PATH = (
    Path(__file__).resolve().parent.parent / "scripts" / "benchmark_synthesize.py"
)
TEXTS_PATH = (
    Path(__file__).resolve().parent.parent / "scripts" / "benchmark_texts.json"
)


def _load_script():
    spec = importlib.util.spec_from_file_location(
        "benchmark_synthesize", SCRIPT_PATH
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


benchmark = _load_script()


class FakeResponse:
    """Resposta HTTP falsa (context manager, como o ``urlopen`` real)."""

    def __init__(self, body=b"", status=200, headers=None):
        self._body = body
        self.status = status
        self.headers = headers or {}

    def read(self):
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class FakeClock:
    """Relógio falso que devolve os valores na ordem."""

    def __init__(self, values):
        self._values = iter(values)

    def __call__(self):
        return next(self._values)


def _synthesize_response(
    *, rvc_seconds="4.61", rvc_segments="2", status="converted", body=b"12345"
):
    headers = {}
    if status is not None:
        headers["X-Koinonia-RVC"] = status
    if rvc_seconds is not None:
        headers["X-Koinonia-RVC-Seconds"] = rvc_seconds
    if rvc_segments is not None:
        headers["X-Koinonia-RVC-Segments"] = rvc_segments
    return FakeResponse(body=body, status=200, headers=headers)


def _urlopen_for(responses):
    """Fábrica de ``urlopen`` falso: dispensa por URL."""

    def fake_urlopen(request):
        url = request.full_url
        if url.endswith("/health"):
            return FakeResponse(
                body=json.dumps(
                    {"rvc": {"provider": "rvc-local", "model": "Eric_Cartman_PTBR"}}
                ).encode("utf-8")
            )
        return responses.pop(0)

    return fake_urlopen


ENTRY = {"id": "curto-saudacao", "label": "curto", "text": "Olá!"}


def test_synthesize_once_records_total_and_rvc_headers():
    clock = FakeClock([100.0, 105.5])
    urlopen = _urlopen_for([_synthesize_response()])
    result = benchmark.synthesize_once(
        "http://127.0.0.1:8000", ENTRY, cold=True, clock=clock, urlopen=urlopen
    )
    assert result["total_seconds"] == 5.5
    assert result["rvc_seconds"] == 4.61
    assert result["rvc_segments"] == 2
    assert result["rvc_status"] == "converted"
    assert result["audio_bytes"] == 5
    assert result["http_status"] == 200
    assert result["cold"] is True
    assert result["text_chars"] == len("Olá!")


def test_synthesize_once_without_rvc_headers_records_nulls():
    clock = FakeClock([0.0, 3.0])
    urlopen = _urlopen_for(
        [_synthesize_response(rvc_seconds=None, rvc_segments=None, status=None)]
    )
    result = benchmark.synthesize_once(
        "http://127.0.0.1:8000", ENTRY, cold=False, clock=clock, urlopen=urlopen
    )
    assert result["total_seconds"] == 3.0
    assert result["rvc_seconds"] is None
    assert result["rvc_segments"] is None
    assert result["rvc_status"] is None


def test_run_benchmark_marks_first_measurement_cold():
    texts = [
        {"id": "t1", "label": "curto", "text": "Um."},
        {"id": "t2", "label": "medio", "text": "Dois. Três."},
        {"id": "t3", "label": "longo", "text": "Quatro. Cinco. Seis."},
    ]
    clock = FakeClock([0.0, 5.5, 10.0, 13.2, 20.0, 27.0])
    urlopen = _urlopen_for([_synthesize_response() for _ in texts])
    result = benchmark.run_benchmark(
        "http://127.0.0.1:8000", texts, clock=clock, urlopen=urlopen
    )
    assert result["provider"] == "rvc-local"
    assert result["model"] == "Eric_Cartman_PTBR"
    assert result["segment_seconds"] == 10
    assert [m["cold"] for m in result["measurements"]] == [True, False, False]
    assert [m["total_seconds"] for m in result["measurements"]] == [5.5, 3.2, 7.0]


def test_http_error_is_recorded_and_run_continues():
    texts = [
        {"id": "t1", "label": "curto", "text": "Um."},
        {"id": "t2", "label": "curto", "text": "Dois."},
        {"id": "t3", "label": "curto", "text": "Três."},
    ]
    clock = FakeClock([0.0, 1.0, 2.0, 3.0, 4.0, 5.0])

    def failing_urlopen(request):
        if request.full_url.endswith("/health"):
            return FakeResponse(
                body=json.dumps({"rvc": {"provider": "rvc-local"}}).encode("utf-8")
            )
        if "Dois." in request.data.decode("utf-8"):
            raise urllib.error.HTTPError(
                request.full_url, 503, "Service Unavailable", hdrs=None,
                fp=io.BytesIO(b"erro"),
            )
        return _synthesize_response()

    result = benchmark.run_benchmark(
        "http://127.0.0.1:8000", texts, clock=clock, urlopen=failing_urlopen
    )
    failed = result["measurements"][1]
    assert failed["http_status"] == 503
    assert failed["rvc_seconds"] is None
    assert failed["rvc_segments"] is None
    assert failed["audio_bytes"] == 0
    assert result["measurements"][0]["http_status"] == 200
    assert result["measurements"][2]["http_status"] == 200


def test_fetch_health_failure_returns_empty():
    def broken_urlopen(request):
        raise urllib.error.URLError("conexão recusada")

    assert benchmark.fetch_health(
        "http://127.0.0.1:8000", urlopen=broken_urlopen
    ) == {"provider": None, "model": None}


def test_write_results_creates_json_with_all_fields(tmp_path):
    result = {
        "started_at": "2026-12-09T00:00:00+00:00",
        "base_url": "http://127.0.0.1:8000",
        "provider": "rvc-local",
        "model": "Eric_Cartman_PTBR",
        "segment_seconds": 10,
        "measurements": [
            {
                "id": "t1",
                "label": "curto",
                "text": "Um.",
                "text_chars": 3,
                "cold": True,
                "total_seconds": 5.5,
                "rvc_seconds": 4.61,
                "rvc_segments": 2,
                "rvc_status": "converted",
                "audio_bytes": 123,
                "http_status": 200,
            }
        ],
    }
    output = tmp_path / "resultados.json"
    benchmark.write_results(result, output)
    loaded = json.loads(output.read_text(encoding="utf-8"))
    assert loaded == result


def test_load_texts_reads_shipped_set():
    texts = benchmark.load_texts(TEXTS_PATH)
    assert len(texts) == 6
    assert [t["label"] for t in texts] == [
        "curto", "curto", "medio", "medio", "longo", "longo",
    ]
    assert texts[0]["text"] == "Olá, eu sou a Koinonia, sua assistente pessoal."
    assert all(t["text"].strip() for t in texts)


def test_load_texts_rejects_invalid(tmp_path):
    bad = tmp_path / "textos.json"
    bad.write_text(json.dumps([{"id": "x"}]), encoding="utf-8")
    with pytest.raises(ValueError, match="sem id, label ou text"):
        benchmark.load_texts(bad)


def test_format_summary_lists_measurements():
    result = {
        "model": "Eric_Cartman_PTBR",
        "provider": "rvc-local",
        "segment_seconds": 10,
        "measurements": [
            {
                "id": "curto-saudacao",
                "cold": True,
                "total_seconds": 7.36,
                "rvc_seconds": 6.27,
                "rvc_segments": 1,
                "rvc_status": "converted",
                "http_status": 200,
            },
            {
                "id": "longo-narracao",
                "cold": False,
                "total_seconds": 12.0,
                "rvc_seconds": None,
                "rvc_segments": None,
                "rvc_status": None,
                "http_status": 503,
            },
        ],
    }
    summary = benchmark.format_summary(result)
    assert "Eric_Cartman_PTBR" in summary
    assert "curto-saudacao" in summary
    assert "7.36" in summary and "6.27" in summary
    assert "longo-narracao" in summary
    assert "503" in summary


def test_main_returns_error_when_texts_are_missing(tmp_path):
    missing = tmp_path / "inexistente.json"
    assert benchmark.main(["--texts", str(missing)]) == 2
