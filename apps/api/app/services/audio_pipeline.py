"""Ponto de extensão do pipeline de áudio (síntese → reprodução).

Todo áudio gerado pela síntese de fala passa por aqui antes de ser
devolvido ao frontend. Hoje a função devolve os bytes sem alteração.

A futura camada de conversão de voz (RVC, change ``rvc-provider-local``)
será inserida NESTE ponto: ela receberá o áudio do TTS e devolverá o
áudio convertido, sem que o frontend precise saber se houve conversão
e sem mudar o contrato do endpoint de síntese.
"""


def process_synthesized_audio(audio_bytes: bytes) -> bytes:
    """Aplica as transformações do pipeline ao áudio sintetizado.

    Sem nenhuma camada ativa, devolve os bytes exatamente como recebeu.
    """
    return audio_bytes
