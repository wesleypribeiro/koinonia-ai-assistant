//! Configuração do app desktop (Fedora/Android), persistida em JSON
//! no diretório de configuração do aplicativo.
//!
//! Nada aqui é segredo: o endereço do backend é configuração pública
//! (decisão 8 da change `versoes-fedora-android`), e o caminho do
//! Python do Applio é só um caminho local. Chaves de API continuam
//! somente no `.env` do backend (`apps/api/.env`), que NUNCA é
//! empacotado junto com o app.

use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

/// Nome do arquivo de configuração dentro do diretório de config.
pub const CONFIG_FILE_NAME: &str = "lili-ai-desktop.json";

/// Caminho padrão do Python do ambiente do Applio no Fedora do Wesley
/// (verificado em 2026-12-08: o venv do Applio fica em
/// `.../Applio/env/`). É só um candidato: o caminho efetivo vem da
/// configuração, da variável `LILI_APPLIO_PYTHON` ou desta lista.
pub const DEFAULT_APPLIO_PYTHON_CANDIDATES: &[&str] =
    &["/home/wesleypribeiro/Documentos/Dione/apps/Applio/env/bin/python"];

/// Configuração do app desktop.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct DesktopConfig {
    /// Fechar a janela minimiza para a bandeja em vez de encerrar o
    /// app (tarefa 3.2). Padrão: verdadeiro.
    pub close_to_tray: bool,
    /// Caminho do Python do ambiente do Applio, usado pelo sidecar
    /// para subir o backend (tarefa 3.3). Vazio = resolver pelos
    /// candidatos padrão e por `LILI_APPLIO_PYTHON`.
    pub applio_python: Option<String>,
    /// Diretório de `apps/api` usado pelo sidecar. Vazio = resolver
    /// automaticamente (recurso empacotado, `LILI_API_DIR` ou
    /// `../api` em desenvolvimento).
    pub api_dir: Option<String>,
    /// Host que o sidecar usa ao subir o backend. Padrão 127.0.0.1.
    /// Use 0.0.0.0 para o Android alcançar o backend na mesma Wi-Fi
    /// (tarefa 4.3) — o mesmo valor de `API_HOST` do `.env`.
    pub backend_host: String,
    /// Porta do backend. Padrão 8000.
    pub backend_port: u16,
}

impl Default for DesktopConfig {
    fn default() -> Self {
        Self {
            close_to_tray: true,
            applio_python: None,
            api_dir: None,
            backend_host: "127.0.0.1".to_string(),
            backend_port: 8000,
        }
    }
}

impl DesktopConfig {
    /// Carrega a configuração do arquivo, ou o padrão quando o arquivo
    /// não existe ou está inválido (nesse caso o erro é registrado e o
    /// padrão é usado, para o app nunca travar por um JSON quebrado).
    pub fn load_from_file(path: &PathBuf) -> Self {
        match fs::read_to_string(path) {
            Ok(contents) => match serde_json::from_str(&contents) {
                Ok(config) => config,
                Err(err) => {
                    eprintln!(
                        "[LiliAI] configuração inválida em {} ({}); usando o padrão",
                        path.display(),
                        err
                    );
                    Self::default()
                }
            },
            Err(_) => Self::default(),
        }
    }

    /// Salva a configuração no arquivo (criando o diretório, se preciso).
    pub fn save_to_file(&self, path: &PathBuf) -> std::io::Result<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let contents = serde_json::to_string_pretty(self)
            .map_err(|err| std::io::Error::new(std::io::ErrorKind::InvalidData, err))?;
        fs::write(path, contents)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_sao_seguros() {
        let config = DesktopConfig::default();
        assert!(config.close_to_tray);
        assert_eq!(config.backend_host, "127.0.0.1");
        assert_eq!(config.backend_port, 8000);
        assert_eq!(config.applio_python, None);
        assert_eq!(config.api_dir, None);
    }

    #[test]
    fn roundtrip_json_preserva_tudo() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(CONFIG_FILE_NAME);
        let config = DesktopConfig {
            close_to_tray: false,
            applio_python: Some("/opt/applio/env/bin/python".to_string()),
            api_dir: Some("/srv/koinonia/api".to_string()),
            backend_host: "0.0.0.0".to_string(),
            backend_port: 8001,
        };
        config.save_to_file(&path).unwrap();
        assert_eq!(DesktopConfig::load_from_file(&path), config);
    }

    #[test]
    fn arquivo_ausente_usa_o_padrao() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(CONFIG_FILE_NAME);
        assert_eq!(
            DesktopConfig::load_from_file(&path),
            DesktopConfig::default()
        );
    }

    #[test]
    fn json_invalido_usa_o_padrao() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(CONFIG_FILE_NAME);
        fs::write(&path, "{ não é json").unwrap();
        assert_eq!(
            DesktopConfig::load_from_file(&path),
            DesktopConfig::default()
        );
    }

    #[test]
    fn json_parcial_completa_com_o_padrao() {
        // Campos ausentes usam o padrão (#[serde(default)]): um arquivo
        // antigo continua válido quando a configuração ganha campos.
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(CONFIG_FILE_NAME);
        fs::write(&path, r#"{"backend_host": "0.0.0.0"}"#).unwrap();
        let config = DesktopConfig::load_from_file(&path);
        assert_eq!(config.backend_host, "0.0.0.0");
        assert!(config.close_to_tray);
        assert_eq!(config.backend_port, 8000);
    }
}
