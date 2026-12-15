//! Lili AI — shell Tauri (Fedora + Android), como biblioteca.
//!
//! O app web (`apps/web`) roda dentro da webview do sistema; o shell
//! adiciona a bandeja (Fedora), o backend acompanhante (Fedora) e o
//! serviço em primeiro plano (Android). A detecção da palavra "Lili"
//! roda no app web (openWakeWord/WASM) — o shell só guarda o estado
//! da escuta e o reflete na bandeja/serviço.
//!
//! A biblioteca existe porque o build Android do Tauri compila o
//! alvo `--lib` (`cargo build --lib --target aarch64-linux-android`):
//! sem `src/lib.rs` o build falha com "no library targets found in
//! package". O `src/main.rs` é só um invólucro fino que chama
//! `run()` — o ponto de entrada móvel (`mobile_entry_point`) fica
//! aqui, em `run()`.
//!
//! Comandos expostos ao app web (ver `commands.rs` e `mobile.rs`):
//! `get_desktop_config`, `set_desktop_config`, `get_listening`,
//! `set_listening`, `get_sidecar_status` e, no Android,
//! `plugin:lili-listening|start_listening_service`,
//! `plugin:lili-listening|stop_listening_service`,
//! `plugin:lili-listening|is_listening_service_running`,
//! `plugin:lili-listening|is_ignoring_battery_optimizations`,
//! `plugin:lili-listening|open_battery_optimization_settings`.

mod commands;
mod config;
mod listening;
mod mobile;
mod sidecar;
#[cfg(not(target_os = "android"))]
mod tray;

use std::sync::Mutex;

use tauri::{Emitter, Manager};

use commands::SidecarStatusState;
use config::{DesktopConfig, CONFIG_FILE_NAME};
use listening::{Listening, SidecarStatus, SIDECAR_STATUS_EVENT};

/// Ponto de entrada do aplicativo (desktop e Android).
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default()
        .plugin(mobile::init())
        .on_permission_request(|_webview, kind| permission_response(kind))
        .manage(Listening::new())
        .manage(SidecarStatusState(Mutex::new(None)))
        .manage(Mutex::new(DesktopConfig::default()))
        .manage(Mutex::new(sidecar::SidecarState::new()))
        .invoke_handler(tauri::generate_handler![
            commands::get_desktop_config,
            commands::set_desktop_config,
            commands::get_listening,
            commands::set_listening,
            commands::get_sidecar_status,
        ])
        .setup(|app| {
            // Configuração persistida (ou o padrão na primeira vez).
            let config_path = app
                .path()
                .app_config_dir()
                .map(|dir| dir.join(CONFIG_FILE_NAME))
                .unwrap_or_else(|_| std::path::PathBuf::from(CONFIG_FILE_NAME));
            let desktop_config = DesktopConfig::load_from_file(&config_path);
            *app.state::<Mutex<DesktopConfig>>().lock().unwrap() = desktop_config.clone();

            #[cfg(not(target_os = "android"))]
            {
                tray::build_tray(app)?;
                start_sidecar(app, &desktop_config);
            }
            #[cfg(target_os = "android")]
            {
                let _ = desktop_config;
            }
            Ok(())
        });

    #[cfg(not(target_os = "android"))]
    {
        builder = builder.on_window_event(|window, event| {
            // Fechar a janela minimiza para a bandeja (tarefa 3.2),
            // em vez de encerrar o app — o comportamento é
            // configurável (`close_to_tray`). A janela é escondida,
            // não destruída: a webview continua rodando e a escuta
            // continua (tarefa 3.4).
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let close_to_tray = window
                    .state::<Mutex<DesktopConfig>>()
                    .lock()
                    .map(|config| config.close_to_tray)
                    .unwrap_or(true);
                if close_to_tray {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        });
    }

    builder
        .build(tauri::generate_context!())
        .expect("erro ao iniciar o Lili AI")
        .run(|app_handle, event| {
            // Ao sair de verdade (menu "Sair" ou o fechamento da
            // janela com close_to_tray desligado), desliga o backend
            // acompanhante junto — o processo filho não pode ficar
            // órfão escutando na porta 8000.
            if let tauri::RunEvent::ExitRequested { .. } = event {
                if let Some(state) = app_handle.try_state::<Mutex<sidecar::SidecarState>>() {
                    state.lock().unwrap().stop();
                }
            }
        });
}

/// Sobe o backend acompanhante em segundo plano (tarefa 3.3).
///
/// Se o Python do Applio ou o diretório de `apps/api` não forem
/// encontrados, ou o backend não responder, o status `failed` é
/// emitido ao app web e o app continua funcionando com o backend
/// manual — nunca trava a abertura por causa do sidecar.
#[cfg(not(target_os = "android"))]
fn start_sidecar(app: &tauri::App, config: &DesktopConfig) {
    let app_handle = app.handle().clone();
    let applio_python = config.applio_python.clone();
    let api_dir = config.api_dir.clone();
    let host = config.backend_host.clone();
    let port = config.backend_port;
    tauri::async_runtime::spawn(async move {
        let set_status = |app: &tauri::AppHandle, status: SidecarStatus| {
            *app.state::<SidecarStatusState>().0.lock().unwrap() = Some(status.clone());
            let _ = app.emit(SIDECAR_STATUS_EVENT, status);
        };
        set_status(&app_handle, SidecarStatus::Starting);
        let python = match sidecar::resolve_applio_python(applio_python.as_deref()) {
            Ok(python) => python,
            Err(err) => {
                set_status(
                    &app_handle,
                    SidecarStatus::Failed {
                        reason: err.to_string(),
                    },
                );
                return;
            }
        };
        let resource_dir = app_handle
            .path()
            .resource_dir()
            .unwrap_or_else(|_| std::path::PathBuf::from("."));
        let current_dir = std::env::current_dir().unwrap_or_else(|_| std::path::PathBuf::from("."));
        let api = match sidecar::resolve_api_dir(
            api_dir.as_deref(),
            Some(resource_dir.as_path()),
            &current_dir,
        ) {
            Ok(api) => api,
            Err(err) => {
                set_status(
                    &app_handle,
                    SidecarStatus::Failed {
                        reason: err.to_string(),
                    },
                );
                return;
            }
        };
        let mut command = sidecar::build_backend_command(&python, &api, &host, port);
        let child = match command.spawn() {
            Ok(child) => child,
            Err(err) => {
                set_status(
                    &app_handle,
                    SidecarStatus::Failed {
                        reason: sidecar::SidecarError::SpawnFalhou(err).to_string(),
                    },
                );
                return;
            }
        };
        // Guarda o processo para desligar junto ao fechar o app.
        if let Some(state) = app_handle.try_state::<Mutex<sidecar::SidecarState>>() {
            state.lock().unwrap().child = Some(child);
        }
        if sidecar::wait_for_backend(&host, port, sidecar::BACKEND_WAIT_TIMEOUT) {
            set_status(&app_handle, SidecarStatus::Ready);
        } else {
            set_status(
                &app_handle,
                SidecarStatus::Failed {
                    reason: sidecar::SidecarError::HealthTimeout {
                        host: host.clone(),
                        port,
                    }
                    .to_string(),
                },
            );
        }
    });
}

/// Resposta às permissões pedidas pela webview.
///
/// A escuta por voz precisa do microfone (`getUserMedia`): sem um
/// tratador registrado, o WebKitGTK nega o pedido por padrão
/// (`NotAllowedError`) e a escuta fica indisponível no app — foi o
/// que a verificação 5.1 encontrou em 2026-12-15. Só o microfone é
/// liberado; câmera, geolocalização e o resto seguem o
/// comportamento padrão da plataforma.
fn permission_response(kind: tauri::webview::PermissionKind) -> tauri::webview::PermissionResponse {
    use tauri::webview::{PermissionKind, PermissionResponse};
    match kind {
        PermissionKind::Microphone => PermissionResponse::Allow,
        _ => PermissionResponse::Default,
    }
}

#[cfg(test)]
mod tests {
    use super::permission_response;
    use tauri::webview::{PermissionKind, PermissionResponse};

    #[test]
    fn libera_o_microfone_para_a_escuta_por_voz() {
        assert_eq!(
            permission_response(PermissionKind::Microphone),
            PermissionResponse::Allow
        );
    }

    #[test]
    fn nao_libera_as_outras_permissoes() {
        for kind in [
            PermissionKind::Camera,
            PermissionKind::Geolocation,
            PermissionKind::Notifications,
            PermissionKind::DisplayCapture,
        ] {
            assert_eq!(
                permission_response(kind),
                PermissionResponse::Default,
                "{kind:?} deveria seguir o padrão da plataforma"
            );
        }
    }
}
