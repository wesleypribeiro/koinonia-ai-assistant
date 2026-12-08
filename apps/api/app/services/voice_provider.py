"""Interface de provedor de voz e o ``LocalRVCProvider``.

O provedor local implementa a interface de conversão de áudio que o
ponto de extensão do pipeline já define (Strategy Pattern): o futuro
``ColabRVCProvider`` implementará a mesma interface. O provedor nunca
carrega o modelo real aqui — ele delega ao ``PersistentRVCEngine``.

Sem modelo configurado, ou com arquivo ausente, o provedor é criado
como indisponível (``is_available == False``) com o motivo explícito:
o backend sobe normalmente e a síntese original continua audível.
"""

import logging
from dataclasses import dataclass
from typing import TYPE_CHECKING, Protocol

from app.services.errors import ProviderError
from app.services.rvc_params import RVCConversionParams

if TYPE_CHECKING:
    from app.services.rvc_engine import PersistentRVCEngine

logger = logging.getLogger("koinonia.rvc")

PROVIDER_NAME = "rvc-local"


@dataclass(frozen=True)
class RVCConversionResult:
    """Resultado de uma conversão RVC local."""

    audio_bytes: bytes
    # Duração real medida da conversão, em segundos (nunca estimada).
    duration_seconds: float
    # Áudio convertido é WAV, reproduzível no navegador.
    media_type: str = "audio/wav"
    model_name: str | None = None
    # Segmentação (ver audio_segments): 1 quando o áudio é menor que
    # o limite de segmento; mais de 1 quando foi dividido.
    segments: int = 1
    # Duração medida de cada conversão de segmento, em segundos.
    segment_durations_seconds: tuple[float, ...] = ()


class VoiceProvider(Protocol):
    """Interface de provedor de voz (local ou Colab)."""

    name: str

    @property
    def is_available(self) -> bool:
        """Se o provedor pode converter agora."""
        ...

    @property
    def unavailable_reason(self) -> str | None:
        """Motivo explícito da indisponibilidade, ou ``None``."""
        ...

    def convert(
        self,
        audio_bytes: bytes,
        params: RVCConversionParams | None = None,
    ) -> RVCConversionResult:
        """Converte o áudio e devolve o resultado com a duração medida."""
        ...


class LocalRVCProvider:
    """Provedor RVC local, atrás da interface de provedor de voz."""

    name = PROVIDER_NAME

    def __init__(
        self,
        *,
        engine: "PersistentRVCEngine | None" = None,
        default_params: RVCConversionParams | None = None,
        unavailable_reason: str | None = None,
    ) -> None:
        self._engine = engine
        self._default_params = default_params or RVCConversionParams()
        self._default_params.validate()
        self._unavailable_reason = unavailable_reason
        if engine is not None and not engine.is_loaded:
            self._unavailable_reason = (
                "Motor RVC local não carregado. "
                "Verifique a configuração do modelo."
            )

    @property
    def is_available(self) -> bool:
        return self._engine is not None and self._unavailable_reason is None

    @property
    def unavailable_reason(self) -> str | None:
        return self._unavailable_reason

    @property
    def engine(self) -> "PersistentRVCEngine | None":
        """Motor persistente, quando o provedor está disponível."""
        return self._engine

    def convert(
        self,
        audio_bytes: bytes,
        params: RVCConversionParams | None = None,
    ) -> RVCConversionResult:
        """Converte o áudio com o modelo local e registra a duração."""
        if not self.is_available or self._engine is None:
            raise ProviderError(
                self._unavailable_reason
                or "Provedor RVC local indisponível.",
                provider=PROVIDER_NAME,
            )
        if not audio_bytes:
            raise ValueError("Áudio vazio: não é possível converter.")
        params = params or self._default_params
        params.validate()
        result = self._engine.convert(audio_bytes, params)
        logger.info(
            "Conversão RVC local concluída em %.2fs (modelo=%s).",
            result.duration_seconds,
            result.model_name or "desconhecido",
        )
        return result

    def unload(self) -> None:
        """Libera o motor persistente (desligamento do backend)."""
        if self._engine is not None:
            self._engine.unload()


def build_local_rvc_provider(settings) -> LocalRVCProvider:
    """Cria o provedor local a partir da configuração; nunca levanta.

    Sem caminhos configurados, ou com arquivos ausentes, devolve um
    provedor indisponível com o motivo explícito — o backend sobe mesmo
    assim. A importação do motor é local para evitar ciclo de importação
    (``rvc_engine`` importa o tipo de resultado deste módulo).
    """
    from app.services.rvc_engine import PersistentRVCEngine

    model_path = settings.rvc_model_path
    index_path = settings.rvc_index_path
    if not model_path and not index_path:
        return LocalRVCProvider(
            unavailable_reason=(
                "Modelo RVC não configurado: defina RVC_MODEL_PATH e "
                "RVC_INDEX_PATH com os caminhos dos arquivos .pth e "
                ".index do modelo autorizado."
            ),
        )
    if not model_path:
        return LocalRVCProvider(
            unavailable_reason=(
                "Modelo RVC incompleto: RVC_INDEX_PATH está definido, mas "
                "RVC_MODEL_PATH (arquivo .pth) não foi configurado."
            ),
        )
    if not index_path:
        return LocalRVCProvider(
            unavailable_reason=(
                "Modelo RVC incompleto: RVC_MODEL_PATH está definido, mas "
                "RVC_INDEX_PATH (arquivo .index) não foi configurado."
            ),
        )
    try:
        engine = PersistentRVCEngine(
            model_path=model_path,
            index_path=index_path,
            applio_path=settings.rvc_applio_path,
            max_segment_seconds=getattr(
                settings, "rvc_segment_seconds", 10
            ),
        )
        engine.load()
    except (FileNotFoundError, PermissionError, ProviderError) as exc:
        return LocalRVCProvider(unavailable_reason=str(exc))
    return LocalRVCProvider(
        engine=engine, default_params=settings.rvc_params
    )


# Registro do provedor configurado no lifespan do backend. O pipeline
# de áudio consulta este registro; sem ele, a síntese segue sem RVC.
_default_provider: LocalRVCProvider | None = None


def set_default_provider(provider: LocalRVCProvider | None) -> None:
    """Define o provedor RVC usado pelo pipeline (lifespan/testes)."""
    global _default_provider
    _default_provider = provider


def get_default_provider() -> LocalRVCProvider | None:
    """Devolve o provedor RVC configurado, ou ``None``."""
    return _default_provider
