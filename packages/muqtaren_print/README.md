# muqtaren_print

EscPosDriver for Merchant Client Apps.

| Target | Send path |
| --- | --- |
| Network | `dart:io` TCP `host:9100` (unchanged) |
| USB | Owned desktop write. Windows: `CreateFileW` / `WriteFile` on usbprint.sys. Linux: `/dev/usb/lp*` and USB-serial nodes. macOS: USB-serial `/dev/cu.usb*` only. |
| Mock | Records bytes for tests |

Behaviour reference (do not delete): `reference/legacy-tauri-desktop/src-tauri/src/printer.rs`. Decision record: `docs/adr/0026-flutter-desktop-usb-escpos.md`.

Cash-drawer kick stays the raw bytes `1B 70 00 19 FA` on the same transport as the receipt.

## Platform limits

- **Windows (primary):** 64-bit. Discovers `USB001`-style DOS devices and present `GUID_DEVINTERFACE_USBPRINT` interfaces. Bytes are not sent through the print spooler. A merchant can also type `USB001`.
- **Linux:** Direct write, same idea as the legacy Linux arm. The user must be allowed to open the node (typically group `lp`). Nodes scanned: `/dev/usb/lp*`, `/dev/lp*`, `/dev/ttyUSB*`, `/dev/ttyACM*`.
- **macOS:** USB-serial callout nodes only. Printer-class USB devices need a network printer on port 9100 until an IOKit bulk-OUT writer exists. Sandbox entitlements: `com.apple.security.network.client`, `com.apple.security.device.usb`, `com.apple.security.device.serial`.

There is no mobile USB OTG path.

## Manual check (hardware not in CI)

1. Plug in an ESC/POS printer and open desktop settings.
2. Choose **USB**, refresh, and pick the device (or type `USB001` / `/dev/usb/lp0`).
3. Complete a cash sale. The receipt should print and the drawer should kick, with no print dialog.
4. Unplug the printer and sell again. The sale remains saved and a snackbar reports the write failure.

```bash
cd packages/muqtaren_print && dart test
```
