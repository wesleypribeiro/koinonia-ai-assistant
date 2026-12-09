"""Benchmark do ``POST /synthesize`` com entradas variadas.

Mede a conversão RVC do provedor local com o conjunto fixo de textos
de ``benchmark_texts.json`` (curtos, médios e longos), distinguindo a
primeira conversão da execução (fria) das conversões aquecidas.

Uso (contra um backend já rodando)::

    python3 apps/api/scripts/benchmark_synthesize.py
    python3 apps/api/scripts/benchmark_synthesize.py --base-url http://127.0.0.1:8000 --output resultados.json

O procedimento de medição reinicia o backend antes de rodar o script,
para que a primeira medição seja a fria (primeira conversão após a
subida — o modelo já é pré-carregado no lifespan, então "fria"
significa primeira conversão, não carregamento do modelo).

Somente biblioteca padrão: roda em qualquer Python 3, sem instalar
nada — inclusive no ambiente Python do Applio. Nenhum áudio é salvo;
só o tamanho em bytes é registrado. Os resultados vão para um arquivo
JSON (``benchmark-results-<AAAAMMDD-HHMMSS>.json`` no diretório atual,
salvo outro caminho com ``--output``) e um resumo é impresso no
terminal. Nenhum número é inventado: o tempo total é medido com
``time.monotonic()`` e o tempo RVC vem do cabeçalho
``X-Koinonia-RVC-Seconds`` informado pelo backend.
"""

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_BASE_URL = "http://127.0.0.1:8000"
DEFAULT_SEGMENT_SECONDS = 10


def load_texts(path: Path) -> list[dict[str, str]]:
    """Lê o conjunto de textos de um arquivo JSON.

    Cada texto tem ``id``, ``label`` (curto/médio/longo) e ``text``.
    """
    with path.open(encoding="utf-8") as handle:
        texts = json.load(handle)
    if not isinstance(texts, list) or not texts:
        raise ValueError(f"conjunto de textos vazio ou inválido: {path}")
    for entry in texts:
        if not {"id", "label", "text"} <= set(entry):
            raise ValueError(f"texto sem id, label ou text: {entry!r}")
    return texts


def fetch_health(base_url: str, *, urlopen=urllib.request.urlopen) -> dict:
    """Lê o ``GET /health`` e devolve provedor e modelo (ou vazios)."""
    request = urllib.request.Request(f"{base_url}/health", method="GET")
    try:
        with urlopen(request) as response:
            body = json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, OSError, ValueError) as exc:
        print(f"aviso: não foi possível ler o /health: {exc}", file=sys.stderr)
        return {"provider": None, "model": None}
    rvc = body.get("rvc") or {}
    return {"provider": rvc.get("provider"), "model": rvc.get("model")}


def synthesize_once(
    base_url: str,
    entry: dict[str, str],
    *,
    cold: bool,
    clock=time.monotonic,
    urlopen=urllib.request.urlopen,
) -> dict:
    """Mede uma chamada ao ``POST /synthesize`` para um texto.

    Registra o tempo total de parede (inclui Edge TTS, segmentação,
    conversão e rede local) e o tempo RVC informado pelo backend nos
    cabeçalhos. Sem conversão, ``rvc_seconds`` e ``rvc_segments`` são
    ``None``. Em erro HTTP, registra o status e continua — uma falha
    não apaga as demais medições.
    """
    payload = json.dumps({"text": entry["text"]}).encode("utf-8")
    request = urllib.request.Request(
        f"{base_url}/synthesize",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    started = clock()
    try:
        with urlopen(request) as response:
            audio = response.read()
            headers = response.headers
            http_status = response.status
    except urllib.error.HTTPError as exc:
        total_seconds = round(clock() - started, 2)
        try:
            exc.read()
        except Exception:  # noqa: BLE001 — o corpo do erro é irrelevante
            pass
        return {
            "id": entry["id"],
            "label": entry["label"],
            "text": entry["text"],
            "text_chars": len(entry["text"]),
            "cold": cold,
            "total_seconds": total_seconds,
            "rvc_seconds": None,
            "rvc_segments": None,
            "rvc_status": None,
            "audio_bytes": 0,
            "http_status": exc.code,
        }
    total_seconds = round(clock() - started, 2)
    rvc_seconds = headers.get("X-Koinonia-RVC-Seconds")
    rvc_segments = headers.get("X-Koinonia-RVC-Segments")
    return {
        "id": entry["id"],
        "label": entry["label"],
        "text": entry["text"],
        "text_chars": len(entry["text"]),
        "cold": cold,
        "total_seconds": total_seconds,
        "rvc_seconds": float(rvc_seconds) if rvc_seconds is not None else None,
        "rvc_segments": int(rvc_segments) if rvc_segments is not None else None,
        "rvc_status": headers.get("X-Koinonia-RVC"),
        "audio_bytes": len(audio),
        "http_status": http_status,
    }


def run_benchmark(
    base_url: str,
    texts: list[dict[str, str]],
    *,
    segment_seconds: int = DEFAULT_SEGMENT_SECONDS,
    clock=time.monotonic,
    urlopen=urllib.request.urlopen,
) -> dict:
    """Executa a medição completa e devolve o resultado.

    A primeira medição é a fria (primeira conversão após a subida do
    backend); as demais são aquecidas.
    """
    started_at = datetime.now(timezone.utc).isoformat()
    health = fetch_health(base_url, urlopen=urlopen)
    measurements = [
        synthesize_once(base_url, entry, cold=(index == 0), clock=clock, urlopen=urlopen)
        for index, entry in enumerate(texts)
    ]
    return {
        "started_at": started_at,
        "base_url": base_url,
        "provider": health["provider"],
        "model": health["model"],
        "segment_seconds": segment_seconds,
        "measurements": measurements,
    }


def default_output_path() -> Path:
    """Nome padrão do arquivo de resultados, com data e hora."""
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    return Path(f"benchmark-results-{stamp}.json")


def write_results(result: dict, output_path: Path) -> None:
    """Grava o resultado da medição num arquivo JSON."""
    with output_path.open("w", encoding="utf-8") as handle:
        json.dump(result, handle, ensure_ascii=False, indent=2)


def format_summary(result: dict) -> str:
    """Resumo legível da medição, para o terminal."""
    lines = [
        f"modelo: {result['model'] or 'desconhecido'}"
        f" (provedor: {result['provider'] or 'desconhecido'})",
        f"segmentos de até {result['segment_seconds']} s",
        "",
        f"{'id':<18} {'fria':<5} {'total (s)':>9} {'RVC (s)':>8} {'segm.':>5}  status",
    ]
    for measurement in result["measurements"]:
        rvc_seconds = measurement["rvc_seconds"]
        rvc_segments = measurement["rvc_segments"]
        rvc_text = f"{rvc_seconds:8.2f}" if rvc_seconds is not None else "       —"
        segments_text = f"{rvc_segments:5d}" if rvc_segments is not None else "    —"
        status = measurement["rvc_status"] or measurement["http_status"]
        cold = "sim" if measurement["cold"] else "não"
        lines.append(
            f"{measurement['id']:<18} {cold:<5} "
            f"{measurement['total_seconds']:9.2f} {rvc_text} {segments_text}  {status}"
        )
    return "\n".join(lines)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    """Argumentos da linha de comando."""
    parser = argparse.ArgumentParser(
        description="Benchmark do POST /synthesize com entradas variadas."
    )
    parser.add_argument(
        "--base-url",
        default=DEFAULT_BASE_URL,
        help=f"URL base do backend (padrão: {DEFAULT_BASE_URL})",
    )
    parser.add_argument(
        "--texts",
        type=Path,
        default=Path(__file__).with_name("benchmark_texts.json"),
        help="arquivo JSON com o conjunto de textos",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="arquivo JSON de saída (padrão: benchmark-results-<data-hora>.json)",
    )
    parser.add_argument(
        "--segment-seconds",
        type=int,
        default=DEFAULT_SEGMENT_SECONDS,
        help=f"valor de RVC_SEGMENT_SECONDS vigente na medição (padrão: {DEFAULT_SEGMENT_SECONDS})",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    """Ponto de entrada: executa a medição e grava os resultados."""
    args = parse_args(argv)
    try:
        texts = load_texts(args.texts)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"erro: não foi possível ler os textos: {exc}", file=sys.stderr)
        return 2
    result = run_benchmark(
        args.base_url, texts, segment_seconds=args.segment_seconds
    )
    output_path = args.output or default_output_path()
    write_results(result, output_path)
    print(format_summary(result))
    print(f"\nresultados gravados em {output_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
