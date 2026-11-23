use serde::{Deserialize, Serialize};
use tauri::Manager;

#[derive(Debug, Serialize, Deserialize)]
pub struct HardwareStatus {
    pub printer_connected: bool,
    pub scanner_connected: bool,
    pub sqlite_connected: bool,
    pub platform: String,
}

#[tauri::command]
fn get_hardware_status() -> HardwareStatus {
    HardwareStatus {
        printer_connected: true,
        scanner_connected: true,
        sqlite_connected: true,
        platform: std::env::consts::OS.to_string(),
    }
}

#[tauri::command]
fn toggle_fullscreen(window: tauri::Window) -> Result<bool, String> {
    let is_fullscreen = window.is_fullscreen().map_err(|e| e.to_string())?;
    window.set_fullscreen(!is_fullscreen).map_err(|e| e.to_string())?;
    Ok(!is_fullscreen)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            get_hardware_status,
            toggle_fullscreen
        ])
        .setup(|app| {
            #[cfg(debug_assertions)]
            {
                let window = app.get_webview_window("main");
                if let Some(w) = window {
                    let _ = w.set_title("MO7I Cloud POS & Cashier (Desktop)");
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
