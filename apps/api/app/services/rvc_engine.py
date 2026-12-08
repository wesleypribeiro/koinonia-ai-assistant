"""Motor de inferência RVC persistente.

O motor vive no processo do FastAPI (criado no lifespan), com o modelo
carregado em memória e reutilizado entre conversões — nenhum processo
Python novo é iniciado por conversão. A inferência, síncrona e pesada
em CPU, roda fora do loop assíncrono (``convert_async`` usa
``asyncio.to_thread``; os endpoints síncronos do FastAPI já rodam em
threadpool).

A inferência em si é delegada a um backend que implementa o protocolo
``RVCInferenceBackend``. O backend padrão, ``ApplioInferenceBackend``,
adapta o ``VoiceConverter`` do Applio (ver
``openspec/changes/archive/2026-12-08-rvc-provider-local/INVESTIGATION.md``): ele importa o
módulo ``rvc/infer/infer.py`` somente por leitura, a partir do caminho
configurado em ``RVC_APPLIO_PATH``, sem modificar a instalação. Como o
``VoiceConverter.convert_audio`` do Applio engole exceções, o adaptador
verifica se o arquivo de saída foi gerado.

Atenção: importar o módulo do Applio exige as dependências dele
(torch, librosa, soundfile etc.) no ambiente Python do backend — na
prática, rodar o backend no ambiente Python do Applio no Fedora. Se a
importação falhar, o erro é explícito e o provedor fica indisponível.

A assinatura de ``convert_audio`` varia entre versões do Applio: a
instalada no Fedora, por exemplo, não tem o parâmetro ``filter_radius``.
Por isso os parâmetros opcionais só são enviados quando a assinatura
verificada em carga os aceita; os quatro parâmetros de caminho são
obrigatórios e a falta de qualquer um deles torna o provedor
indisponível com erro explícito.

O ``VoiceConverter`` do Applio lê ``rvc/configs/48000.json`` por
caminho relativo ao diretório de trabalho — rodar o backend a partir
de ``apps/api`` fazia o ``/health`` responder ``rvc.available: false``
com ``No such file or directory: 'rvc/configs/48000.json'`` (verificado
no Fedora em 2026-12-08). Por isso o adaptador troca temporariamente o
diretório de trabalho para o ``RVC_APPLIO_PATH`` ao instanciar o
conversor e a cada conversão, restaurando-o em seguida. A troca é
global ao processo, então quem chama precisa serializar — o motor
(``PersistentRVCEngine``) já serializa carga e conversão com um lock.
"""

import asyncio
import importlib.util
import inspect
import logging
import os
import sys
import tempfile
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator, Protocol

from app.services.audio_format import decode_mp3_to_wav, validate_wav
from app.services.audio_segments import concatenate_wav, split_wav
from app.services.errors import ProviderError
from app.services.rvc_params import RVCConversionParams
from app.services.voice_provider import PROVIDER_NAME, RVCConversionResult

logger = logging.getLogger("koinonia.rvc")

# Ponto de entrada do Applio identificado na investigação (tarefa 1.1).
# Candidato grounded em cópia pública do código; a versão instalada no
# Fedora pode diferir — o adaptador verifica a assinatura em carga.
APPLIO_INFER_RELATIVE_PATH = Path("rvc") / "infer" / "infer.py"
APPLIO_CONVERTER_CLASS = "VoiceConverter"
APPLIO_CONVERT_METHOD = "convert_audio"
# Parâmetros que a assinatura de convert_audio precisa ter.
REQUIRED_CONVERT_PARAMS = (
    "audio_input_path",
    "audio_output_path",
    "model_path",
    "index_path",
)


class RVCInferenceBackend(Protocol):
    """Protocolo de backend de inferência RVC (Applio ou falso)."""

    @property
    def is_loaded(self) -> bool:
        """Se o modelo está carregado neste backend."""
        ...

    def load(self, model_path: str, index_path: str) -> None:
        """Carrega o modelo; falha com erro explícito se não conseguir."""
        ...

    def convert_wav(
        self, wav_bytes: bytes, params: RVCConversionParams
    ) -> bytes:
        """Converte WAV 16 kHz mono e devolve WAV convertido."""
        ...

    def unload(self) -> None:
        """Libera os recursos do backend."""
        ...


class ApplioInferenceBackend:
    """Adaptador do ``VoiceConverter`` do Applio para o protocolo."""

    def __init__(self, applio_path: str | None) -> None:
        if not applio_path:
            raise ProviderError(
                "Caminho do Applio não configurado: defina RVC_APPLIO_PATH "
                "com o diretório do código-fonte do Applio (o que contém "
                "rvc/infer/infer.py).",
                provider=PROVIDER_NAME,
            )
        self._applio_path = Path(applio_path)
        if not self._applio_path.is_dir():
            raise ProviderError(
                "Diretório do Applio não encontrado: "
                f"{self._applio_path}",
                provider=PROVIDER_NAME,
            )
        self._converter = None
        self._model_path: str | None = None
        self._index_path: str | None = None
        # Parâmetros aceitos pela assinatura verificada em load().
        self._accepted_params: set[str] = set()

    @property
    def is_loaded(self) -> bool:
        return self._converter is not None

    @contextmanager
    def _in_applio_directory(self) -> Iterator[None]:
        """Troca temporariamente o diretório de trabalho para o Applio.

        O ``VoiceConverter`` lê ``rvc/configs/48000.json`` por caminho
        relativo; sem isso a instanciação falha quando o backend roda a
        partir de outro diretório. Restaura o diretório anterior sempre,
        mesmo se a operação falhar.
        """
        previous = os.getcwd()
        os.chdir(self._applio_path)
        try:
            yield
        finally:
            os.chdir(previous)

    def load(self, model_path: str, index_path: str) -> None:
        """Importa o ``VoiceConverter`` e pré-carrega o modelo."""
        if self._converter is not None:
            return
        infer_path = self._applio_path / APPLIO_INFER_RELATIVE_PATH
        if not infer_path.is_file():
            raise ProviderError(
                "Ponto de entrada de inferência do Applio não encontrado: "
                f"{infer_path} — verifique RVC_APPLIO_PATH.",
                provider=PROVIDER_NAME,
            )
        module = self._import_infer_module(infer_path)
        converter_cls = getattr(module, APPLIO_CONVERTER_CLASS, None)
        if converter_cls is None:
            raise ProviderError(
                "Ponto de entrada do Applio incompatível: "
                f"{infer_path} não define a classe "
                f"{APPLIO_CONVERTER_CLASS}.",
                provider=PROVIDER_NAME,
            )
        convert = getattr(converter_cls, APPLIO_CONVERT_METHOD, None)
        if convert is None:
            raise ProviderError(
                "Ponto de entrada do Applio incompatível: "
                f"{APPLIO_CONVERTER_CLASS} não define o método "
                f"{APPLIO_CONVERT_METHOD}.",
                provider=PROVIDER_NAME,
            )
        try:
            signature = inspect.signature(convert)
        except (TypeError, ValueError) as exc:
            raise ProviderError(
                "Não foi possível verificar a assinatura de "
                f"{APPLIO_CONVERTER_CLASS}.{APPLIO_CONVERT_METHOD}: {exc}",
                provider=PROVIDER_NAME,
            ) from exc
        missing = [
            name
            for name in REQUIRED_CONVERT_PARAMS
            if name not in signature.parameters
        ]
        if missing:
            names = ", ".join(missing)
            raise ProviderError(
                "Ponto de entrada do Applio incompatível: "
                f"{APPLIO_CONVERTER_CLASS}.{APPLIO_CONVERT_METHOD} não "
                f"aceita o(s) parâmetro(s): {names}. A versão instalada "
                "do Applio difere da investigada.",
                provider=PROVIDER_NAME,
            )
        # Parâmetros opcionais só são enviados se a versão instalada os
        # aceitar: a instalada no Fedora, por exemplo, não tem
        # ``filter_radius`` — passá-lo sempre quebraria a conversão.
        self._accepted_params = set(signature.parameters)
        try:
            with self._in_applio_directory():
                converter = converter_cls()
        except Exception as exc:
            raise ProviderError(
                "Falha ao instanciar o conversor do Applio: "
                f"{exc}",
                provider=PROVIDER_NAME,
            ) from exc
        self._converter = converter
        self._model_path = model_path
        self._index_path = index_path
        # Pré-carregamento: valida o checkpoint na inicialização.
        # Na versão inspecionada, convert_audio invoca get_vc a cada
        # conversão; o pré-carregamento aquece o processo e valida o
        # modelo, mas a recarga por conversão é interna do Applio.
        preload = getattr(converter, "get_vc", None)
        if preload is not None:
            try:
                with self._in_applio_directory():
                    preload(model_path, 0)
            except Exception as exc:
                self._converter = None
                raise ProviderError(
                    "Falha ao pré-carregar o modelo RVC "
                    f"({model_path}): {exc}",
                    provider=PROVIDER_NAME,
                ) from exc

    def _import_infer_module(self, infer_path: Path):
        """Importa ``rvc/infer/infer.py`` somente por leitura.

        O módulo usa importações relativas ao pacote do Applio, por isso
        o diretório do Applio entra temporariamente no ``sys.path`` e é
        removido em seguida. Nenhum arquivo da instalação é alterado.
        """
        sys.path.insert(0, str(self._applio_path))
        try:
            spec = importlib.util.spec_from_file_location(
                "koinonia_applio_infer", infer_path
            )
            if spec is None or spec.loader is None:
                raise ProviderError(
                    "Não foi possível carregar o módulo de inferência "
                    f"do Applio: {infer_path}",
                    provider=PROVIDER_NAME,
                )
            module = importlib.util.module_from_spec(spec)
            try:
                spec.loader.exec_module(module)
            except ImportError as exc:
                raise ProviderError(
                    "Não foi possível importar o módulo de inferência "
                    "do Applio (dependência ausente no ambiente Python "
                    f"do backend): {exc}. Rode o backend no ambiente "
                    "Python do Applio.",
                    provider=PROVIDER_NAME,
                ) from exc
            return module
        finally:
            if sys.path and sys.path[0] == str(self._applio_path):
                sys.path.pop(0)

    def convert_wav(
        self, wav_bytes: bytes, params: RVCConversionParams
    ) -> bytes:
        """Converte o WAV com o ``VoiceConverter`` do Applio."""
        if self._converter is None:
            raise ProviderError(
                "Backend do Applio não carregado: chame load() antes de "
                "converter.",
                provider=PROVIDER_NAME,
            )
        with tempfile.TemporaryDirectory(prefix="koinonia-rvc-") as tmp_dir:
            input_path = os.path.join(tmp_dir, "entrada.wav")
            output_path = os.path.join(tmp_dir, "saida.wav")
            with open(input_path, "wb") as audio_file:
                audio_file.write(wav_bytes)
            try:
                optional_kwargs = {
                    "pitch": params.pitch_shift,
                    "f0_method": params.f0_method,
                    "index_rate": params.index_rate,
                    "volume_envelope": params.rms_mix_rate,
                    "protect": params.protect,
                    "filter_radius": params.filter_radius,
                    "export_format": "WAV",
                }
                supported_kwargs = {
                    name: value
                    for name, value in optional_kwargs.items()
                    if name in self._accepted_params
                }
                with self._in_applio_directory():
                    self._converter.convert_audio(
                        audio_input_path=input_path,
                        audio_output_path=output_path,
                        model_path=self._model_path,
                        index_path=self._index_path,
                        **supported_kwargs,
                    )
            except Exception as exc:
                raise ProviderError(
                    f"A conversão RVC no Applio falhou: {exc}",
                    provider=PROVIDER_NAME,
                ) from exc
            # convert_audio engole exceções: a saída precisa existir.
            if not os.path.isfile(output_path):
                raise ProviderError(
                    "A conversão RVC no Applio não gerou áudio de saída.",
                    provider=PROVIDER_NAME,
                )
            with open(output_path, "rb") as audio_file:
                converted = audio_file.read()
        validate_wav(converted)
        return converted

    def unload(self) -> None:
        """Libera a referência ao conversor (nada é escrito no Applio)."""
        self._converter = None
        self._model_path = None
        self._index_path = None


class PersistentRVCEngine:
    """Motor de inferência RVC persistente no processo do backend."""

    def __init__(
        self,
        *,
        model_path: str,
        index_path: str,
        applio_path: str | None = None,
        backend: RVCInferenceBackend | None = None,
        decode_audio=decode_mp3_to_wav,
        max_segment_seconds: float = 10,
    ) -> None:
        self._model_path = model_path
        self._index_path = index_path
        self._validate_model_file(model_path)
        self._validate_model_file(index_path)
        self._backend = backend or ApplioInferenceBackend(applio_path)
        self._decode_audio = decode_audio
        if max_segment_seconds <= 0:
            raise ValueError(
                "Duração máxima do segmento deve ser maior que zero."
            )
        self._max_segment_seconds = max_segment_seconds
        self._lock = threading.Lock()
        self._is_loaded = False
        self._load_count = 0
        self._conversion_count = 0
        self._last_conversion_duration_seconds: float | None = None

    @staticmethod
    def _validate_model_file(path: str) -> None:
        if not os.path.isfile(path):
            raise FileNotFoundError(
                f"Arquivo do modelo RVC não encontrado: {path}"
            )
        if not os.access(path, os.R_OK):
            raise PermissionError(
                f"Arquivo do modelo RVC sem permissão de leitura: {path}"
            )

    @property
    def model_path(self) -> str:
        return self._model_path

    @property
    def index_path(self) -> str:
        return self._index_path

    @property
    def model_name(self) -> str:
        return Path(self._model_path).stem

    @property
    def is_loaded(self) -> bool:
        return self._is_loaded

    @property
    def load_count(self) -> int:
        """Quantas vezes o modelo foi carregado de fato (idempotente)."""
        return self._load_count

    @property
    def conversion_count(self) -> int:
        return self._conversion_count

    @property
    def last_conversion_duration_seconds(self) -> float | None:
        """Duração real medida da última conversão, em segundos."""
        return self._last_conversion_duration_seconds

    def load(self) -> None:
        """Pré-carrega o modelo (idempotente; uma só vez por processo)."""
        with self._lock:
            if self._is_loaded:
                return
            self._backend.load(self._model_path, self._index_path)
            self._is_loaded = True
            self._load_count += 1
            logger.info(
                "Modelo RVC carregado: %s", self._model_path
            )

    def convert(
        self, audio_bytes: bytes, params: RVCConversionParams
    ) -> RVCConversionResult:
        """Converte o áudio MP3 da síntese e devolve WAV convertido.

        Uma conversão por vez (o lock serializa); o mesmo motor e o
        mesmo backend são reutilizados entre conversões, sem novo
        processo. Áudios longos são divididos em segmentos de no
        máximo ``max_segment_seconds`` antes da conversão e os trechos
        convertidos são concatenados em um único WAV. A duração medida
        cobre decodificação + inferência de todos os segmentos.
        """
        if not audio_bytes:
            raise ValueError("Áudio vazio: não é possível converter.")
        if not self._is_loaded:
            raise ProviderError(
                "Motor RVC não carregado: o modelo não foi "
                "pré-carregado na inicialização.",
                provider=PROVIDER_NAME,
            )
        params.validate()
        with self._lock:
            started = time.monotonic()
            wav_bytes = self._decode_audio(audio_bytes)
            segments = split_wav(wav_bytes, self._max_segment_seconds)
            converted_chunks = []
            durations = []
            for segment in segments:
                result = self._convert_wav_locked(segment, params)
                converted_chunks.append(result.audio_bytes)
                durations.append(result.duration_seconds)
            duration = time.monotonic() - started
            self._last_conversion_duration_seconds = duration
            return RVCConversionResult(
                audio_bytes=concatenate_wav(converted_chunks),
                duration_seconds=duration,
                model_name=self.model_name,
                segments=len(segments),
                segment_durations_seconds=tuple(durations),
            )

    def convert_wav(
        self, wav_bytes: bytes, params: RVCConversionParams
    ) -> RVCConversionResult:
        """Converte um único WAV já decodificado (16 kHz mono).

        Usado para um trecho da conversão segmentada; para o áudio
        completo, use ``convert``.
        """
        if not wav_bytes:
            raise ValueError("Áudio vazio: não é possível converter.")
        if not self._is_loaded:
            raise ProviderError(
                "Motor RVC não carregado: o modelo não foi "
                "pré-carregado na inicialização.",
                provider=PROVIDER_NAME,
            )
        params.validate()
        with self._lock:
            return self._convert_wav_locked(wav_bytes, params)

    def _convert_wav_locked(
        self, wav_bytes: bytes, params: RVCConversionParams
    ) -> RVCConversionResult:
        """Converte um WAV com o backend; assume o lock já adquirido."""
        started = time.monotonic()
        validate_wav(wav_bytes)
        converted = self._backend.convert_wav(wav_bytes, params)
        validate_wav(converted)
        duration = time.monotonic() - started
        self._conversion_count += 1
        self._last_conversion_duration_seconds = duration
        return RVCConversionResult(
            audio_bytes=converted,
            duration_seconds=duration,
            model_name=self.model_name,
            segments=1,
            segment_durations_seconds=(duration,),
        )

    async def convert_async(
        self, audio_bytes: bytes, params: RVCConversionParams
    ) -> RVCConversionResult:
        """Converte fora do loop assíncrono (threadpool)."""
        return await asyncio.to_thread(self.convert, audio_bytes, params)

    def unload(self) -> None:
        """Libera o backend e marca o motor como não carregado."""
        with self._lock:
            self._backend.unload()
            self._is_loaded = False
