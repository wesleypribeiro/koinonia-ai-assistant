"""Conversão de formato de áudio para a inferência RVC.

A inferência RVC espera WAV (16 kHz, mono — a mesma taxa que o
``load_audio_infer`` do Applio usa), mas a síntese gera MP3. Este módulo
decodifica o MP3 com o binário ``ffmpeg`` do sistema.

O ``ffmpeg`` é uma ferramenta de conversão de formato, não o motor de
inferência: usá-lo não viola a regra de não iniciar um novo processo
Python por conversão — a inferência continua em processo, no
``PersistentRVCEngine``. O áudio decodificado nunca é salvo em disco
pelo backend (só passa por pipes) e o WAV de saída do motor é devolvido
em memória.
"""

import subprocess
import wave
from io import BytesIO

from app.services.errors import ProviderError

# Taxa e canais esperados pela inferência RVC (ver INVESTIGATION.md).
TARGET_SAMPLE_RATE = 16000
TARGET_CHANNELS = 1


def decode_mp3_to_wav(audio_bytes: bytes) -> bytes:
    """Decodifica MP3 para WAV 16 kHz mono, em memória.

    Levanta ``ProviderError`` com mensagem explícita quando o ffmpeg não
    está instalado ou o áudio não pode ser decodificado.
    """
    if not audio_bytes:
        raise ProviderError(
            "Áudio vazio: não é possível converter sem áudio de entrada.",
            provider="rvc-local",
        )
    try:
        process = subprocess.run(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-i",
                "pipe:0",
                "-ar",
                str(TARGET_SAMPLE_RATE),
                "-ac",
                str(TARGET_CHANNELS),
                "-f",
                "wav",
                "pipe:1",
            ],
            input=audio_bytes,
            capture_output=True,
            check=False,
        )
    except FileNotFoundError as exc:
        raise ProviderError(
            "ffmpeg não encontrado: instale o ffmpeg para usar a voz RVC "
            "local (ele decodifica o áudio da síntese para o formato da "
            "inferência).",
            provider="rvc-local",
        ) from exc
    if process.returncode != 0 or not process.stdout:
        raise ProviderError(
            "Não foi possível decodificar o áudio da síntese para o "
            "formato da inferência RVC.",
            provider="rvc-local",
        )
    validate_wav(process.stdout)
    return process.stdout


def validate_wav(wav_bytes: bytes) -> None:
    """Valida que os bytes são um WAV com ao menos um frame de áudio."""
    if not wav_bytes:
        raise ProviderError(
            "A conversão RVC retornou áudio vazio.",
            provider="rvc-local",
        )
    try:
        with wave.open(BytesIO(wav_bytes), "rb") as wav_file:
            if wav_file.getnframes() == 0:
                raise ProviderError(
                    "A conversão RVC retornou áudio vazio.",
                    provider="rvc-local",
                )
    except ProviderError:
        raise
    except (wave.Error, EOFError) as exc:
        raise ProviderError(
            "A conversão RVC retornou áudio em formato inválido "
            "(esperado WAV).",
            provider="rvc-local",
        ) from exc
