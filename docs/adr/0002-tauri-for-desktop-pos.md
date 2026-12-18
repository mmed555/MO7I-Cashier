# Tauri for Windows and macOS Desktop POS

> **Status:** superseded by [ADR 0025](./0025-flutter-merchant-clients.md) for shipping merchant desktop UI/runtime. Kept for historical context.

We will build the offline-capable desktop POS application using Tauri (Rust + WebView) instead of Electron. Tauri produces 10-15MB binaries that run smoothly on low-spec POS hardware with minimal RAM overhead (30-40MB vs 200+MB), while providing native OS bindings to ESC/POS thermal printers, barcode scanners, and an embedded SQLite database.
