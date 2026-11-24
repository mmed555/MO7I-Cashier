pub mod printer;

use printer::{EscPos, PrinterTarget, ReceiptPayload};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::{Emitter, Manager};

#[derive(Debug, Serialize, Deserialize)]
pub struct HardwareStatus {
    pub printer_connected: bool,
    pub scanner_connected: bool,
    pub sqlite_connected: bool,
    pub platform: String,
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct TerminalSessionState {
    pub is_locked: bool,
    pub lock_reason: Option<String>,
}

fn fnv1a_64(seed: u64, inputs: &[&str]) -> u64 {
    const FNV_PRIME: u64 = 0x0000_0100_0000_01B3;
    let mut hash = seed;
    for part in inputs {
        for &byte in part.as_bytes() {
            hash ^= byte as u64;
            hash = hash.wrapping_mul(FNV_PRIME);
        }
        hash ^= 0xFF;
        hash = hash.wrapping_mul(FNV_PRIME);
    }
    hash
}

fn read_trimmed_file(path: &str) -> String {
    std::fs::read_to_string(path)
        .map(|s| s.trim().to_string())
        .unwrap_or_default()
}

pub fn compute_device_fingerprint() -> String {
    let machine_id = read_trimmed_file("/etc/machine-id");
    let dbus_id = read_trimmed_file("/var/lib/dbus/machine-id");
    let etc_hostname = read_trimmed_file("/etc/hostname");
    let hostname = std::env::var("HOSTNAME")
        .or_else(|_| std::env::var("COMPUTERNAME"))
        .unwrap_or_default();
    let user = std::env::var("USER")
        .or_else(|_| std::env::var("USERNAME"))
        .unwrap_or_default();

    let parts = [
        std::env::consts::OS,
        std::env::consts::ARCH,
        std::env::consts::FAMILY,
        machine_id.as_str(),
        dbus_id.as_str(),
        etc_hostname.as_str(),
        hostname.as_str(),
        user.as_str(),
    ];

    let hi = fnv1a_64(0xCBF2_9CE4_8422_2325, &parts);
    let lo = fnv1a_64(0x8422_2325_CBF2_9CE4, &parts);
    format!("mo7i-{:016x}{:016x}", hi, lo)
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
fn get_device_fingerprint() -> String {
    compute_device_fingerprint()
}

#[tauri::command]
fn lock_terminal_session(
    app: tauri::AppHandle,
    state: tauri::State<'_, Mutex<TerminalSessionState>>,
    reason: Option<String>,
) -> Result<TerminalSessionState, String> {
    let mut guard = state
        .lock()
        .map_err(|_| "Failed to acquire terminal session lock".to_string())?;
    guard.is_locked = true;
    guard.lock_reason = Some(reason.unwrap_or_else(|| "KILL_SWITCH_ACTIVE".to_string()));
    let snapshot = guard.clone();
    drop(guard);

    let _ = app.emit("terminal-locked", &snapshot);
    Ok(snapshot)
}

#[tauri::command]
fn clear_local_session_state(app: tauri::AppHandle) -> Result<(), String> {
    if let Ok(data_dir) = app.path().app_local_data_dir() {
        for filename in ["session.json", "auth_token", "auth_token.json"] {
            let path = data_dir.join(filename);
            if path.exists() {
                let _ = std::fs::remove_file(path);
            }
        }
    }

    let _ = app.emit("session-cleared", ());
    Ok(())
}

#[tauri::command]
fn toggle_fullscreen(window: tauri::Window) -> Result<bool, String> {
    let is_fullscreen = window.is_fullscreen().map_err(|e| e.to_string())?;
    window
        .set_fullscreen(!is_fullscreen)
        .map_err(|e| e.to_string())?;
    Ok(!is_fullscreen)
}

#[tauri::command]
fn print_receipt(target: PrinterTarget, receipt: ReceiptPayload) -> Result<(), String> {
    let bytes = EscPos::build_receipt(&receipt);
    printer::send_bytes(&target, &bytes)
}

#[tauri::command]
fn print_raw_escpos(target: PrinterTarget, data: Vec<u8>) -> Result<(), String> {
    printer::send_bytes(&target, &data)
}

#[tauri::command]
fn open_cash_drawer(target: PrinterTarget) -> Result<(), String> {
    printer::send_bytes(&target, EscPos::CASH_DRAWER_KICK)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(Mutex::new(TerminalSessionState::default()))
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            get_hardware_status,
            get_device_fingerprint,
            lock_terminal_session,
            clear_local_session_state,
            toggle_fullscreen,
            print_receipt,
            print_raw_escpos,
            open_cash_drawer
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

#[cfg(test)]
mod tests {
    use super::compute_device_fingerprint;

    #[test]
    fn device_fingerprint_is_deterministic() {
        let first = compute_device_fingerprint();
        let second = compute_device_fingerprint();
        assert_eq!(first, second);
        assert!(first.starts_with("mo7i-"));
        assert_eq!(first.len(), 37);
    }
}

