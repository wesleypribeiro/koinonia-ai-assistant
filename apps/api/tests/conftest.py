"""Configuração do Pytest.

Define ``APP_ENV=test`` antes de qualquer importação de ``app``,
porque a configuração do backend é validada na importação.
"""

import os

# Também herdado pelos subprocessos que verificam a configuração padrão.
os.environ["PYTHON_DOTENV_DISABLED"] = "1"
os.environ["APP_ENV"] = "test"
for key in ("OPENAI_API_KEY", "RVC_COLAB_TOKEN", "RVC_COLAB_ENDPOINT_URL", "API_HOST"):
    os.environ.pop(key, None)
