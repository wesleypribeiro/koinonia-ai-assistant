//! Serviço em primeiro plano no Android (tarefa 4.2).
//!
//! O plugin `lili-listening` liga o `LiliListeningService` (Kotlin,
//! em `gen/android/app/src/main/java/dev/koinonia/lili_ai/`), um
//! serviço em primeiro plano do tipo microfone com notificação
//! persistente ("Ouvindo por 'Lili...'"). O serviço mantém o processo
//! em primeiro plano para a webview continuar captando o microfone
//! com o app em segundo plano e a tela bloqueada — a detecção em si
//! continua na webview (openWakeWord/WASM); o serviço não captura
//! áudio, só segura o processo vivo (com `PARTIAL_WAKE_LOCK`).
//!
//! Limitações honestas (a validar no aparelho, tarefa 5.4): o sistema
//! pode matar o serviço sob pressão de memória; alguns fabricantes
//! restringem ainda mais o segundo plano; e a bateria é afetada — o
//! consumo real só se mede no aparelho, sem inventar valores. O
//! serviço para ao desligar a escuta (`set_listening(false)`).
//!
//! O app web chama UM comando (`set_listening`) e este módulo resolve
//! o lado Android. Os comandos do plugin também existem para uso
//! direto (`plugin:lili-listening|start_listening_service`, etc.).

use serde::{Deserialize, Serialize};
#[cfg(target_os = "android")]
use tauri::{plugin::PluginApi, Manager};
use tauri::{
    plugin::{Builder, TauriPlugin},
    AppHandle, Runtime,
};

use crate::listening::ListeningState;

/// Resposta do plugin Kotlin (serializada de volta pelo `Invoke`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceStatus {
    pub running: bool,
}

/// Nome do plugin (o frontend invoca `plugin:lili-listening|<cmd>`).
pub const PLUGIN_NAME: &str = "lili-listening";

/// Pacote Java do plugin Kotlin (ver `gen/android/...`).
#[cfg(target_os = "android")]
const PLUGIN_PACKAGE: &str = "dev.koinonia.lili_ai";
/// Nome simples da classe Kotlin do plugin.
#[cfg(target_os = "android")]
const PLUGIN_CLASS: &str = "LiliListeningPlugin";

/// Constrói o plugin. No Android, o `setup` registra o plugin Kotlin
/// e guarda o handle no estado do app; no desktop o plugin não faz
/// nada (os comandos retornam erro explícito de plataforma).
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new(PLUGIN_NAME)
        .invoke_handler(tauri::generate_handler![
            start_listening_service,
            stop_listening_service,
            is_listening_service_running,
            is_ignoring_battery_optimizations,
            open_battery_optimization_settings,
        ])
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            {
                let handle = register_plugin(api)?;
                app.manage(handle);
            }
            #[cfg(not(target_os = "android"))]
            {
                let _ = (app, api);
            }
            Ok(())
        })
        .build()
}

#[cfg(target_os = "android")]
fn register_plugin<R: Runtime>(
    api: PluginApi<R, ()>,
) -> Result<tauri::plugin::PluginHandle<R>, Box<dyn std::error::Error>> {
    // O primeiro argumento é o pacote Java (vira caminho JNI) e o
    // segundo é o nome simples da classe Kotlin.
    let handle = api.register_android_plugin(PLUGIN_PACKAGE, PLUGIN_CLASS)?;
    Ok(handle)
}

/// Liga/desliga o serviço conforme o estado da escuta. Chamado pelo
/// `set_listening` (commands.rs). No desktop não faz nada.
#[cfg_attr(not(target_os = "android"), allow(dead_code))]
pub fn apply_listening_service<R: Runtime>(app: &AppHandle<R>, state: ListeningState) {
    #[cfg(target_os = "android")]
    {
        let result = match state {
            ListeningState::On => start_service(app),
            ListeningState::Off => stop_service(app),
        };
        if let Err(err) = result {
            eprintln!("[LiliAI] serviço em primeiro plano: {err}");
        }
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, state);
    }
}

#[cfg(target_os = "android")]
fn plugin_handle<R: Runtime>(app: &AppHandle<R>) -> Result<tauri::plugin::PluginHandle<R>, String> {
    app.try_state::<tauri::plugin::PluginHandle<R>>()
        .map(|h| h.inner().clone())
        .ok_or_else(|| "Plugin lili-listening não registrado".to_string())
}

#[cfg(target_os = "android")]
fn start_service<R: Runtime>(app: &AppHandle<R>) -> Result<ServiceStatus, String> {
    let handle = plugin_handle(app)?;
    handle
        .run_mobile_plugin("start", serde_json::json!({}))
        .map_err(|err| format!("Falha ao iniciar o serviço: {err}"))
}

#[cfg(target_os = "android")]
fn stop_service<R: Runtime>(app: &AppHandle<R>) -> Result<ServiceStatus, String> {
    let handle = plugin_handle(app)?;
    handle
        .run_mobile_plugin("stop", serde_json::json!({}))
        .map_err(|err| format!("Falha ao parar o serviço: {err}"))
}

/// Liga o serviço em primeiro plano (notificação "Ouvindo por
/// 'Lili...'"). Só existe no Android.
#[tauri::command]
pub fn start_listening_service<R: Runtime>(app: AppHandle<R>) -> Result<ServiceStatus, String> {
    #[cfg(target_os = "android")]
    {
        start_service(&app)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Err("Serviço em primeiro plano só existe no Android".to_string())
    }
}

/// Para o serviço em primeiro plano (a notificação some). Só no Android.
#[tauri::command]
pub fn stop_listening_service<R: Runtime>(app: AppHandle<R>) -> Result<ServiceStatus, String> {
    #[cfg(target_os = "android")]
    {
        stop_service(&app)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Err("Serviço em primeiro plano só existe no Android".to_string())
    }
}

/// Informa se o serviço em primeiro plano está rodando. Só no Android.
#[tauri::command]
pub fn is_listening_service_running<R: Runtime>(
    app: AppHandle<R>,
) -> Result<ServiceStatus, String> {
    #[cfg(target_os = "android")]
    {
        let handle = plugin_handle(&app)?;
        handle
            .run_mobile_plugin("isRunning", serde_json::json!({}))
            .map_err(|err| format!("Falha ao consultar o serviço: {err}"))
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Err("Serviço em primeiro plano só existe no Android".to_string())
    }
}

/// Informa se o app está isento da otimização de bateria (o sistema
/// pode matar o serviço sem a isenção). Só no Android.
#[tauri::command]
pub fn is_ignoring_battery_optimizations<R: Runtime>(app: AppHandle<R>) -> Result<bool, String> {
    #[cfg(target_os = "android")]
    {
        let handle = plugin_handle(&app)?;
        handle
            .run_mobile_plugin("isIgnoringBatteryOptimizations", serde_json::json!({}))
            .map_err(|err| format!("Falha ao consultar a bateria: {err}"))
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Err("Otimização de bateria só existe no Android".to_string())
    }
}

/// Abre a tela do sistema para pedir a isenção de otimização de
/// bateria (o app não pede a permissão direto — o usuário confirma
/// na tela do Android). Só no Android.
#[tauri::command]
pub fn open_battery_optimization_settings<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        let handle = plugin_handle(&app)?;
        let _: serde_json::Value = handle
            .run_mobile_plugin("openBatteryOptimizationSettings", serde_json::json!({}))
            .map_err(|err| format!("Falha ao abrir as configurações: {err}"))?;
        Ok(())
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Err("Otimização de bateria só existe no Android".to_string())
    }
}
