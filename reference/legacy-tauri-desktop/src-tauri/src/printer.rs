use serde::{Deserialize, Serialize};
use std::io::Write;
use std::net::{SocketAddr, TcpStream};
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "address")]
pub enum PrinterTarget {
    Network(String), // e.g. "192.168.1.200:9100"
    Usb(String),     // e.g. "USB001" or path
    Mock,            // Development and test simulator
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReceiptItem {
    pub name: String,
    pub quantity: f64,
    pub price: f64,
    pub total: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReceiptPayload {
    pub store_name: String,
    pub invoice_number: String,
    pub date: String,
    pub cashier_name: String,
    pub items: Vec<ReceiptItem>,
    pub subtotal: f64,
    pub tax: f64,
    pub grand_total: f64,
    pub payment_method: String,
    pub footer_message: Option<String>,
}

pub struct EscPos;

impl EscPos {
    pub const INIT: &'static [u8] = &[0x1B, 0x40];
    pub const ALIGN_CENTER: &'static [u8] = &[0x1B, 0x61, 0x01];
    pub const ALIGN_LEFT: &'static [u8] = &[0x1B, 0x61, 0x00];
    pub const ALIGN_RIGHT: &'static [u8] = &[0x1B, 0x61, 0x02];
    pub const BOLD_ON: &'static [u8] = &[0x1B, 0x45, 0x01];
    pub const BOLD_OFF: &'static [u8] = &[0x1B, 0x45, 0x00];
    pub const DOUBLE_SIZE: &'static [u8] = &[0x1D, 0x21, 0x11];
    pub const NORMAL_SIZE: &'static [u8] = &[0x1D, 0x21, 0x00];
    pub const FEED_AND_CUT: &'static [u8] = &[0x1D, 0x56, 0x41, 0x03];
    pub const CASH_DRAWER_KICK: &'static [u8] = &[0x1B, 0x70, 0x00, 0x19, 0xFA];

    pub fn build_receipt(payload: &ReceiptPayload) -> Vec<u8> {
        let mut buffer = Vec::new();

        // 1. Initialize
        buffer.extend_from_slice(Self::INIT);

        // 2. Header
        buffer.extend_from_slice(Self::ALIGN_CENTER);
        buffer.extend_from_slice(Self::DOUBLE_SIZE);
        buffer.extend_from_slice(Self::BOLD_ON);
        buffer.extend_from_slice(payload.store_name.as_bytes());
        buffer.push(b'\n');
        buffer.extend_from_slice(Self::NORMAL_SIZE);
        buffer.extend_from_slice(Self::BOLD_OFF);

        let invoice_line = format!("Invoice: {}\nDate: {}\nCashier: {}\n", payload.invoice_number, payload.date, payload.cashier_name);
        buffer.extend_from_slice(invoice_line.as_bytes());
        buffer.extend_from_slice(b"--------------------------------\n");

        // 3. Items
        buffer.extend_from_slice(Self::ALIGN_LEFT);
        for item in &payload.items {
            let line = format!("{:<16} x{:<3} {:>8.2}\n", item.name, item.quantity, item.total);
            buffer.extend_from_slice(line.as_bytes());
        }
        buffer.extend_from_slice(b"--------------------------------\n");

        // 4. Totals
        buffer.extend_from_slice(Self::ALIGN_RIGHT);
        buffer.extend_from_slice(Self::BOLD_ON);
        let total_line = format!("TOTAL: {:.2} ({})\n", payload.grand_total, payload.payment_method);
        buffer.extend_from_slice(total_line.as_bytes());
        buffer.extend_from_slice(Self::BOLD_OFF);

        // 5. Footer & Cut
        buffer.extend_from_slice(Self::ALIGN_CENTER);
        if let Some(msg) = &payload.footer_message {
            buffer.extend_from_slice(msg.as_bytes());
            buffer.push(b'\n');
        }
        buffer.extend_from_slice(b"\n\n");
        buffer.extend_from_slice(Self::FEED_AND_CUT);

        buffer
    }
}

pub fn send_bytes(target: &PrinterTarget, data: &[u8]) -> Result<(), String> {
    match target {
        PrinterTarget::Network(addr_str) => {
            let addr: SocketAddr = addr_str
                .parse()
                .map_err(|e| format!("Invalid network printer address '{}': {}", addr_str, e))?;

            let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(3))
                .map_err(|e| format!("Could not connect to printer at '{}': {}", addr_str, e))?;

            stream
                .write_all(data)
                .map_err(|e| format!("Failed to write data to printer: {}", e))?;

            stream.flush().map_err(|e| format!("Flush failed: {}", e))?;
            Ok(())
        }
        PrinterTarget::Usb(path) => {
            // Simulated / direct file write on supported OS
            #[cfg(target_os = "linux")]
            {
                use std::fs::OpenOptions;
                let mut file = OpenOptions::new()
                    .write(true)
                    .open(path)
                    .map_err(|e| format!("Could not open USB printer at '{}': {}", path, e))?;
                file.write_all(data).map_err(|e| e.to_string())?;
                file.flush().map_err(|e| e.to_string())?;
            }
            #[cfg(not(target_os = "linux"))]
            {
                let _ = path;
                let _ = data;
            }
            Ok(())
        }
        PrinterTarget::Mock => {
            // Development and test simulator
            Ok(())
        }
    }
}
