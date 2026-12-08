"""Divisão e concatenação de WAV para a conversão RVC segmentada.

Áudios longos da síntese são divididos em trechos de no máximo
``RVC_SEGMENT_SECONDS`` segundos antes da conversão, para que cada
chamada ao ``VoiceConverter`` do Applio fique limitada — o caminho
lento da inferência — e para que a duração de cada trecho possa ser
medida e exibida na interface. Os trechos convertidos são
concatenados em um único WAV antes de voltar ao frontend, sem mudar
o contrato do endpoint.

Só a biblioteca padrão é usada (``wave``): nenhuma dependência nova.
O corte é feito em fronteiras de frame do WAV decodificado (16 kHz,
mono), então nenhum quadro é corrompido.
"""

import wave
from io import BytesIO

from app.services.audio_format import validate_wav


def _wav_params(wav_bytes: bytes) -> tuple[int, int, int, bytes]:
    """Lê parâmetros e frames de um WAV válido."""
    with wave.open(BytesIO(wav_bytes), "rb") as wav_file:
        channels = wav_file.getnchannels()
        sampwidth = wav_file.getsampwidth()
        framerate = wav_file.getframerate()
        frames = wav_file.readframes(wav_file.getnframes())
    return channels, sampwidth, framerate, frames


def _write_wav(
    channels: int, sampwidth: int, framerate: int, frames: bytes
) -> bytes:
    """Escreve frames em um WAV com os parâmetros dados."""
    buffer = BytesIO()
    with wave.open(buffer, "wb") as wav_file:
        wav_file.setnchannels(channels)
        wav_file.setsampwidth(sampwidth)
        wav_file.setframerate(framerate)
        wav_file.writeframes(frames)
    return buffer.getvalue()


def split_wav(wav_bytes: bytes, max_seconds: float) -> list[bytes]:
    """Divide um WAV em trechos de no máximo ``max_seconds`` segundos.

    Devolve ao menos um trecho. Um WAV menor que o limite volta
    inteiro, em um único trecho.
    """
    if max_seconds <= 0:
        raise ValueError(
            "Duração máxima do segmento deve ser maior que zero."
        )
    validate_wav(wav_bytes)
    channels, sampwidth, framerate, frames = _wav_params(wav_bytes)
    frame_size = channels * sampwidth
    frames_per_segment = max(1, int(max_seconds * framerate))
    total_frames = len(frames) // frame_size
    segments = []
    for start in range(0, total_frames, frames_per_segment):
        end = min(start + frames_per_segment, total_frames)
        segments.append(
            _write_wav(
                channels,
                sampwidth,
                framerate,
                frames[start * frame_size : end * frame_size],
            )
        )
    return segments


def concatenate_wav(chunks: list[bytes]) -> bytes:
    """Junta trechos WAV com os mesmos parâmetros em um único WAV.

    Um único trecho é devolvido sem alteração, preservando os bytes
    originais. Trechos com parâmetros diferentes são rejeitados.
    """
    if not chunks:
        raise ValueError("Nenhum segmento para concatenar.")
    if len(chunks) == 1:
        return chunks[0]
    channels, sampwidth, framerate, first_frames = _wav_params(chunks[0])
    all_frames = [first_frames]
    for chunk in chunks[1:]:
        other_channels, other_sampwidth, other_framerate, frames = (
            _wav_params(chunk)
        )
        if (
            other_channels != channels
            or other_sampwidth != sampwidth
            or other_framerate != framerate
        ):
            raise ValueError(
                "Segmentos com parâmetros de WAV diferentes não podem "
                "ser concatenados."
            )
        all_frames.append(frames)
    return _write_wav(
        channels, sampwidth, framerate, b"".join(all_frames)
    )
