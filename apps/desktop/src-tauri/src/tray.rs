//! Bandeja do sistema (tarefa 3.2).
//!
//! O app minimiza para a bandeja, com menu (abrir, ligar/desligar a
//! escuta, sair) e indicação de escuta (ícone e texto). Fechar a
//! janela não encerra o app quando a escuta está ligada — e, por
//! padrão (`close_to_tray`), nem quando está desligada: o
//! comportamento é configurável em `DesktopConfig`.

use tauri::{
    menu::{Menu, MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, Manager,
};

use crate::listening::ListeningState;

/// IDs dos itens de menu da bandeja.
pub const MENU_OPEN: &str = "abrir";
pub const MENU_TOGGLE_LISTENING: &str = "alternar-escuta";
pub const MENU_QUIT: &str = "sair";

/// Ícone da bandeja com a escuta desligada (o ícone do app).
const ICON_IDLE: &[u8] = include_bytes!("../icons/icon.png");
/// Ícone da bandeja com a escuta ligada (esfera com anel ciano).
const ICON_LISTENING: &[u8] = include_bytes!("../icons/icon-listening.png");

/// Monta o menu da bandeja para um estado de escuta.
fn build_menu<R: tauri::Runtime>(
    manager: &impl Manager<R>,
    state: ListeningState,
) -> tauri::Result<Menu<R>> {
    let toggle =
        MenuItemBuilder::with_id(MENU_TOGGLE_LISTENING, state.toggle_label()).build(manager)?;
    let open = MenuItemBuilder::with_id(MENU_OPEN, "Abrir").build(manager)?;
    let quit = MenuItemBuilder::with_id(MENU_QUIT, "Sair").build(manager)?;
    MenuBuilder::new(manager)
        .item(&open)
        .item(&toggle)
        .separator()
        .item(&quit)
        .build()
}

/// Constrói a bandeja com o menu inicial (escuta desligada).
pub fn build_tray(app: &App) -> tauri::Result<()> {
    let menu = build_menu(app, ListeningState::Off)?;
    let icon = tauri::image::Image::from_bytes(ICON_IDLE).map_err(|err| {
        tauri::Error::Io(std::io::Error::new(std::io::ErrorKind::InvalidData, err))
    })?;

    let _tray = TrayIconBuilder::with_id("lili-ai")
        .icon(icon)
        .tooltip(ListeningState::Off.label())
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            match event.id().as_ref() {
                MENU_OPEN => {
                    if let Some(window) = app.get_webview_window("main") {
                        let _ = window.show();
                        let _ = window.set_focus();
                    }
                }
                MENU_TOGGLE_LISTENING => {
                    // A interface confirma o resultado por set_listening.
                    if let Some(window) = app.get_webview_window("main") {
                        if window
                            .eval("document.getElementById('lili-listening-toggle')?.click()")
                            .is_err()
                        {
                            eprintln!("[LiliAI] Não foi possível acionar a escuta pela bandeja.");
                        }
                    }
                }
                MENU_QUIT => {
                    app.exit(0);
                }
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| {
            // Um clique na bandeja abre a janela (o menu abre com o
            // botão direito).
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        })
        .build(app)?;
    Ok(())
}

/// Atualiza a bandeja para refletir o estado da escuta: texto do
/// tooltip, rótulo do item de menu e ícone (reconstrói o menu com o
/// rótulo certo).
pub fn refresh_tray(app: &tauri::AppHandle, state: ListeningState) {
    if let Some(tray) = app.tray_by_id("lili-ai") {
        let _ = tray.set_tooltip(Some(state.label()));
        let icon_bytes = match state {
            ListeningState::Off => ICON_IDLE,
            ListeningState::On => ICON_LISTENING,
        };
        if let Ok(image) = tauri::image::Image::from_bytes(icon_bytes) {
            let _ = tray.set_icon(Some(image));
        }
        if let Ok(menu) = build_menu(app, state) {
            let _ = tray.set_menu(Some(menu));
        }
    }
}
