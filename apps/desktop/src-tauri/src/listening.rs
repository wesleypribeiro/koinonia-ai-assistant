//! Estado da escuta da palavra "Lili" no shell (tarefas 3.2 e 3.4).
//!
//! A WebView executa a detecção local por openWakeWord via WASM.
//! O shell encaminha o clique da bandeja para a interface e atualiza
//! o ícone quando recebe a confirmação da escuta. Nenhum áudio passa
//! pelo shell.
//!
//! Escuta em segundo plano no Fedora (3.4): o caminho usado é a
//! webview com a janela oculta — fechar a janela esconde o app na
//! bandeja e a webview continua rodando (o WebKitGTK não suspende a
//! página quando a janela é ocultada), então a detecção continua.
//! Limitação honesta: se o sistema suspender o processo ou a webview
//! for descartada, a escuta para; não há captura nativa em Rust nesta
//! v1 (exigiria cpal + ONNX Runtime no lado nativo). A verificação
//! real é a 5.2, feita pelo Wesley no Fedora.

use std::sync::Mutex;

use serde::Serialize;

/// Estado da escuta, espelhado na bandeja e no app web.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ListeningState {
    /// Escuta desligada: o microfone é liberado, nada é detectado.
    Off,
    /// Escuta ligada: a webview detecta "Lili" no dispositivo.
    On,
}

impl ListeningState {
    /// Texto exibido na bandeja e na notificação, sempre em texto
    /// (nunca só cor ou animação — decisão 7 da change).
    pub fn label(self) -> &'static str {
        match self {
            ListeningState::Off => "Escuta desligada",
            ListeningState::On => "Ouvindo por 'Lili...'",
        }
    }

    /// Rótulo do item de menu que alterna o estado.
    pub fn toggle_label(self) -> &'static str {
        match self {
            ListeningState::Off => "Ligar escuta",
            ListeningState::On => "Desligar escuta",
        }
    }
}

/// Guarda compartilhado do estado da escuta (lido pela bandeja e
/// pelos comandos do frontend).
pub struct Listening {
    state: Mutex<ListeningState>,
}

impl Listening {
    pub fn new() -> Self {
        Self {
            state: Mutex::new(ListeningState::Off),
        }
    }

    pub fn get(&self) -> ListeningState {
        *self.state.lock().unwrap()
    }

    pub fn set(&self, state: ListeningState) {
        *self.state.lock().unwrap() = state;
    }
}

impl Default for Listening {
    fn default() -> Self {
        Self::new()
    }
}

/// Nome do evento enviado à webview quando a escuta muda (o app web
/// ouve e liga/desliga o motor de wake word; o shell não toca no
/// microfone diretamente).
pub const LISTENING_CHANGED_EVENT: &str = "lili://listening-changed";

/// Nome do evento enviado à webview com o status do sidecar.
pub const SIDECAR_STATUS_EVENT: &str = "lili://sidecar-status";

/// Status do backend acompanhante, enviado ao app web.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "snake_case", tag = "status")]
pub enum SidecarStatus {
    Starting,
    Ready,
    Failed { reason: String },
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reflete_estado_confirmado_pela_interface() {
        let listening = Listening::new();
        assert_eq!(listening.get(), ListeningState::Off);
        listening.set(ListeningState::On);
        assert_eq!(listening.get(), ListeningState::On);
        listening.set(ListeningState::Off);
        assert_eq!(listening.get(), ListeningState::Off);
    }

    #[test]
    fn rotulos_sao_texto_e_mencionam_a_palavra() {
        assert_eq!(ListeningState::On.label(), "Ouvindo por 'Lili...'");
        assert_eq!(ListeningState::Off.label(), "Escuta desligada");
        assert_eq!(ListeningState::Off.toggle_label(), "Ligar escuta");
        assert_eq!(ListeningState::On.toggle_label(), "Desligar escuta");
    }

    #[test]
    fn sidecar_status_serializa_para_o_frontend() {
        let ready = serde_json::to_string(&SidecarStatus::Ready).unwrap();
        assert_eq!(ready, r#"{"status":"ready"}"#);
        let failed = serde_json::to_string(&SidecarStatus::Failed {
            reason: "Python não encontrado".to_string(),
        })
        .unwrap();
        assert!(failed.contains(r#""status":"failed""#));
        assert!(failed.contains("Python não encontrado"));
    }
}
