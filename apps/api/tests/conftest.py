"""Configuração do Pytest.

Define ``APP_ENV=test`` antes de qualquer importação de ``app``,
porque a configuração do backend é validada na importação.
"""

import os

os.environ.setdefault("APP_ENV", "test")
