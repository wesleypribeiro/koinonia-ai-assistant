"""Interface de provedor de voz, o ``LocalRVCProvider`` e o ``ColabRVCProvider``.

Os provedores implementam a interface de conversão de áudio que o
ponto de extensão do pipeline já define (Strategy Pattern). O provedor
nunca carrega o modelo real aqui — o local delega ao
``PersistentRVCEngine`` e o Colab delega ao endpoint HTTP do notebook.

Sem modelo configurado, ou com arquivo ausente, o provedor local é
criado como indisponível (``is_available == False``) com o motivo
explícito; sem a URL do endpoint, o provedor Colab é criado da mesma
forma. O backend sobe normalmente e a síntese original continua
audível.
"""

import logging
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import TYPE_CHECKING, Protocol

from app.services.audio_format import decode_mp3_to_wav, validate_wav
from app.services.audio_segments import concatenate_wav, split_wav
from app.services.errors import ProviderError
from app.services.rvc_params import RVCConversionParams

if TYPE_CHECKING:
    from app.services.rvc_engine import PersistentRVCEngine

logger = logging.getLogger("koinonia.rvc")

PROVIDER_NAME = "rvc-local"
COLAB_PROVIDER_NAME = "rvc-colab"
VALID_PROVIDER_NAMES = (PROVIDER_NAME, COLAB_PROVIDER_NAME)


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

    @property
    def model_name(self) -> str | None:
        """Nome do modelo ativo, ou ``None`` sem modelo carregado."""
        ...

    def convert(
        self,
        audio_bytes: bytes,
        params: RVCConversionParams | None = None,
    ) -> RVCConversionResult:
        """Converte o áudio e devolve o resultado com a duração medida."""
        ...

    def unload(self) -> None:
        """Libera os recursos do provedor (desligamento do backend)."""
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

    @property
    def model_name(self) -> str | None:
        """Nome do modelo carregado, ou ``None`` sem motor carregado."""
        if self._engine is not None and self._engine.is_loaded:
            return self._engine.model_name
        return None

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


class ColabRVCProvider:
    """Provedor RVC no Colab, atrás da interface de provedor de voz.

    Converte por HTTP contra o endpoint de inferência do notebook no
    Colab (ver ``openspec/changes/rvc-provider-colab/COLAB_SETUP.md``):
    um POST por segmento, com o WAV no corpo e os parâmetros RVC por
    query. Só a biblioteca padrão é usada (``urllib``).

    O provedor é experimental: a URL do endpoint é informada
    manualmente a cada sessão do Colab — não há automação para iniciar,
    manter viva ou reiniciar a sessão, nem túnel automático. Após uma
    falha de conversão, o provedor se marca indisponível até o reinício
    do backend, para que as requisições seguintes caiam direto para o
    fallback local sem pagar o timeout do Colab morto a cada vez.
    """

    name = COLAB_PROVIDER_NAME

    def __init__(
        self,
        *,
        endpoint_url: str | None = None,
        token: str | None = None,
        timeout_seconds: int = 60,
        model_name: str | None = None,
        default_params: RVCConversionParams | None = None,
        unavailable_reason: str | None = None,
        urlopen=urllib.request.urlopen,
        decode_audio=decode_mp3_to_wav,
        max_segment_seconds: float = 10,
    ) -> None:
        self._endpoint_url = endpoint_url
        self._token = token
        self._timeout_seconds = timeout_seconds
        self._model_name = model_name
        self._default_params = default_params or RVCConversionParams()
        self._default_params.validate()
        self._unavailable_reason = unavailable_reason
        self._failure_reason: str | None = None
        self._urlopen = urlopen
        self._decode_audio = decode_audio
        if max_segment_seconds <= 0:
            raise ValueError(
                "Duração máxima do segmento deve ser maior que zero."
            )
        self._max_segment_seconds = max_segment_seconds

    @property
    def is_available(self) -> bool:
        return (
            self._endpoint_url is not None
            and self._unavailable_reason is None
            and self._failure_reason is None
        )

    @property
    def unavailable_reason(self) -> str | None:
        return self._failure_reason or self._unavailable_reason

    @property
    def model_name(self) -> str | None:
        """Rótulo do modelo em execução no Colab, ou ``None``."""
        return self._model_name

    def convert(
        self,
        audio_bytes: bytes,
        params: RVCConversionParams | None = None,
    ) -> RVCConversionResult:
        """Converte o áudio no endpoint do Colab e registra a duração."""
        if not self.is_available or self._endpoint_url is None:
            raise ProviderError(
                self.unavailable_reason
                or "Provedor RVC no Colab indisponível.",
                provider=COLAB_PROVIDER_NAME,
            )
        if not audio_bytes:
            raise ValueError("Áudio vazio: não é possível converter.")
        params = params or self._default_params
        params.validate()
        started = time.monotonic()
        try:
            wav_bytes = self._decode_audio(audio_bytes)
            segments = split_wav(wav_bytes, self._max_segment_seconds)
            converted_chunks = []
            durations = []
            for segment in segments:
                result = self._convert_segment(segment, params)
                converted_chunks.append(result)
                durations.append(result[1])
            duration = time.monotonic() - started
        except ProviderError as exc:
            # Memória de falha (decisão 5 do design): o Colab fica
            # indisponível até o reinício do backend; o pipeline cai
            # para o fallback local já nesta requisição.
            self._failure_reason = exc.message
            raise
        logger.info(
            "Conversão RVC no Colab concluída em %.2fs (modelo=%s).",
            duration,
            self._model_name or "desconhecido",
        )
        return RVCConversionResult(
            audio_bytes=concatenate_wav(
                [chunk for chunk, _ in converted_chunks]
            ),
            duration_seconds=duration,
            model_name=self._model_name,
            segments=len(segments),
            segment_durations_seconds=tuple(durations),
        )

    def _convert_segment(
        self, segment_wav: bytes, params: RVCConversionParams
    ) -> tuple[bytes, float]:
        """Converte um segmento no endpoint e devolve (áudio, duração)."""
        assert self._endpoint_url is not None
        query = urllib.parse.urlencode(
            {
                "f0_method": params.f0_method,
                "pitch": params.pitch_shift,
                "index_rate": params.index_rate,
                "rms_mix_rate": params.rms_mix_rate,
                "protect": params.protect,
            }
        )
        separator = "&" if "?" in self._endpoint_url else "?"
        headers = {"Content-Type": "audio/wav"}
        if self._token:
            headers["Authorization"] = f"Bearer {self._token}"
        request = urllib.request.Request(
            f"{self._endpoint_url}{separator}{query}",
            data=segment_wav,
            headers=headers,
            method="POST",
        )
        started = time.monotonic()
        try:
            with self._urlopen(
                request, timeout=self._timeout_seconds
            ) as response:
                converted = response.read()
        except urllib.error.HTTPError as exc:
            raise ProviderError(
                "O endpoint do Colab respondeu "
                f"HTTP {exc.code} na conversão.",
                provider=COLAB_PROVIDER_NAME,
            ) from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise ProviderError(
                "Não foi possível alcançar o endpoint do Colab: "
                f"{exc}.",
                provider=COLAB_PROVIDER_NAME,
            ) from exc
        duration = time.monotonic() - started
        try:
            validate_wav(converted)
        except ProviderError as exc:
            raise ProviderError(
                "O endpoint do Colab devolveu áudio inválido.",
                provider=COLAB_PROVIDER_NAME,
            ) from exc
        return converted, duration

    def unload(self) -> None:
        """Nada persistente para liberar (o endpoint vive no Colab)."""
        return None


def build_colab_rvc_provider(settings) -> ColabRVCProvider:
    """Cria o provedor Colab a partir da configuração; nunca levanta.

    Sem a URL do endpoint configurada, devolve um provedor
    indisponível com o motivo explícito — o backend sobe mesmo assim,
    com o provedor local.
    """
    endpoint_url = getattr(settings, "rvc_colab_endpoint_url", None)
    if not endpoint_url:
        return ColabRVCProvider(
            unavailable_reason=(
                "Endpoint do Colab não configurado: defina "
                "RVC_COLAB_ENDPOINT_URL com a URL do endpoint de "
                "conversão do notebook no Colab."
            ),
        )
    return ColabRVCProvider(
        endpoint_url=endpoint_url,
        token=getattr(settings, "rvc_colab_token", None),
        timeout_seconds=getattr(settings, "rvc_colab_timeout_seconds", 60),
        model_name=getattr(settings, "rvc_colab_model_name", None),
        default_params=settings.rvc_params,
        max_segment_seconds=getattr(settings, "rvc_segment_seconds", 10),
    )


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


# Registro dos provedores configurados no lifespan do backend. O
# pipeline de áudio consulta este registro; sem ele, a síntese segue
# sem RVC. O provedor principal é o configurado por RVC_PROVIDER; o
# outro é o fallback automático quando o principal falha.
_default_provider: VoiceProvider | None = None
_fallback_provider: VoiceProvider | None = None


def set_default_provider(provider: VoiceProvider | None) -> None:
    """Define o provedor RVC principal usado pelo pipeline (lifespan/testes)."""
    global _default_provider
    _default_provider = provider


def get_default_provider() -> VoiceProvider | None:
    """Devolve o provedor RVC principal configurado, ou ``None``."""
    return _default_provider


def set_fallback_provider(provider: VoiceProvider | None) -> None:
    """Define o provedor RVC de fallback (lifespan/testes)."""
    global _fallback_provider
    _fallback_provider = provider


def get_fallback_provider() -> VoiceProvider | None:
    """Devolve o provedor RVC de fallback configurado, ou ``None``."""
    return _fallback_provider
