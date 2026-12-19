# muqtaren_cashier

Flutter Merchant Client App (Windows/macOS/Linux) — ADR 0025.

Same shell as mobile, with a tenant-scoped Drift SyncQueue flushed to `POST /api/sync/batch`. ESC/POS via `packages/muqtaren_print` (TCP `:9100`, desktop USB, mock). Legacy Tauri printer reference: `reference/legacy-tauri-desktop/src-tauri/src/printer.rs`.

```bash
export PATH=/opt/flutter/bin:$PATH
flutter pub get && flutter analyze && flutter test
flutter run -d linux
```
