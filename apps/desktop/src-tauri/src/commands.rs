//! Comandos Tauri invocáveis pelo app web (`invoke`).
//!
//! O app web (agente web) usa estes comandos para ler/trocar a
//! configuração do desktop e ligar/desligar a escuta. No Android, o
//! `set_listening` também liga/desliga o serviço em primeiro plano
//! (ver `mobile.rs`) — o frontend chama um só comando e o shell faz
//! o certo em cada plataforma.

use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager};

use crate::config::{DesktopConfig, CONFIG_FILE_NAME};
use crate::listening::{Listening, ListeningState, LISTENING_CHANGED_EVENT};

/// Último status conhecido do sidecar, para o frontend consultar.
pub struct SidecarStatusState(pub Mutex<Option<crate::listening::SidecarStatus>>);

/// Caminho do arquivo de configuração do app.
pub fn config_file_path(app: &AppHandle) -> std::path::PathBuf {
    app.path()
        .app_config_dir()
        .map(|dir| dir.join(CONFIG_FILE_NAME))
        .unwrap_or_else(|_| std::path::PathBuf::from(CONFIG_FILE_NAME))
}

/// Aplica um novo estado de escuta: guarda no estado, avisa o app web
/// por evento, atualiza a bandeja (desktop) e o serviço em primeiro
/// plano (Android).
pub fn apply_listening_state(app: &AppHandle, state: ListeningState) {
    app.state::<Listening>().set(state);
    let _ = app.emit(LISTENING_CHANGED_EVENT, state);

    #[cfg(not(target_os = "android"))]
    crate::tray::refresh_tray(app, state);

    #[cfg(target_os = "android")]
    crate::mobile::apply_listening_service(app, state);
}

#[tauri::command]
pub fn get_desktop_config(app: AppHandle) -> DesktopConfig {
    app.state::<Mutex<DesktopConfig>>().lock().unwrap().clone()
}

#[tauri::command]
pub fn set_desktop_config(app: AppHandle, config: DesktopConfig) -> Result<(), String> {
    {
        let state = app.state::<Mutex<DesktopConfig>>();
        let mut current = state.lock().unwrap();
        *current = config.clone();
    }
    let path = config_file_path(&app);
    config
        .save_to_file(&path)
        .map_err(|err| format!("Não foi possível salvar a configuração: {err}"))
}

#[tauri::command]
pub fn get_listening(app: AppHandle) -> ListeningState {
    app.state::<Listening>().get()
}

/// Liga ou desliga a escuta. O app web chama este comando a partir do
/// botão de escuta; o shell repassa o estado ao motor de wake word
/// (evento `lili://listening-changed`) e, no Android, ao serviço em
/// primeiro plano.
#[tauri::command]
pub fn set_listening(app: AppHandle, listening: bool) -> ListeningState {
    let state = if listening {
        ListeningState::On
    } else {
        ListeningState::Off
    };
    apply_listening_state(&app, state);
    state
}

#[tauri::command]
pub fn get_sidecar_status(app: AppHandle) -> Option<crate::listening::SidecarStatus> {
    app.state::<SidecarStatusState>().0.lock().unwrap().clone()
}
