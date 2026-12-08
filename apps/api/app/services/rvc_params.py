"""Parâmetros de conversão RVC.

Módulo sem dependências do resto da aplicação (para que ``app.config``
possa validar os valores de ambiente sem importação circular).

Os padrões e os intervalos seguem a assinatura de
``VoiceConverter.convert_audio`` do Applio inspecionada na tarefa 1.1
(ver ``openspec/changes/archive/2026-12-08-rvc-provider-local/INVESTIGATION.md``):
``f0_method="rmvpe"``, ``index_rate=0.75``, ``volume_envelope=1``,
``protect=0.5`` e ``filter_radius=3``. A afinação fina pertence à
change ``benchmark-validation``.
"""

from dataclasses import dataclass

# Métodos de extração de F0 aceitos pela inferência RVC/Applio.
VALID_F0_METHODS = ("pm", "harvest", "dio", "crepe", "rmvpe", "fcpe", "rmvpe+")


@dataclass(frozen=True)
class RVCConversionParams:
    """Parâmetros de uma conversão RVC, com validação explícita."""

    f0_method: str = "rmvpe"
    # Transposição em semitons (parâmetro ``pitch`` do Applio).
    pitch_shift: int = 0
    # Taxa de uso do índice de características (0..1).
    index_rate: float = 0.75
    # Taxa de mistura RMS (parâmetro ``volume_envelope`` do Applio).
    rms_mix_rate: float = 1.0
    # Proteção de consoantes sonoras (0..0.5).
    protect: float = 0.5
    # Raio do filtro de suavização (0..7).
    filter_radius: int = 3

    def validate(self) -> None:
        """Valida todos os parâmetros; levanta ``ValueError`` explícito."""
        if self.f0_method not in VALID_F0_METHODS:
            valid = ", ".join(VALID_F0_METHODS)
            raise ValueError(
                f"f0_method inválido: {self.f0_method!r}. "
                f"Valores válidos: {valid}"
            )
        if not -12 <= self.pitch_shift <= 12:
            raise ValueError(
                f"pitch_shift inválido: {self.pitch_shift}. "
                "Intervalo válido: -12 a 12 semitons."
            )
        if not 0.0 <= self.index_rate <= 1.0:
            raise ValueError(
                f"index_rate inválido: {self.index_rate}. "
                "Intervalo válido: 0.0 a 1.0."
            )
        if not 0.0 <= self.rms_mix_rate <= 1.0:
            raise ValueError(
                f"rms_mix_rate inválido: {self.rms_mix_rate}. "
                "Intervalo válido: 0.0 a 1.0."
            )
        if not 0.0 <= self.protect <= 0.5:
            raise ValueError(
                f"protect inválido: {self.protect}. "
                "Intervalo válido: 0.0 a 0.5."
            )
        if not 0 <= self.filter_radius <= 7:
            raise ValueError(
                f"filter_radius inválido: {self.filter_radius}. "
                "Intervalo válido: 0 a 7."
            )
