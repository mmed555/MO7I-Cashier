# Flutter desktop USB ESC/POS transport

Merchant desktop printing keeps the legacy EscPosDriver contract: silent raw bytes, no operating-system print dialog. Network printers stay on TCP `:9100` in Dart. USB no longer succeeds as an empty stub.

## Considered options

1. **OS print spooler** (`WritePrinter`, CUPS, or a spooler plugin). Rejected: it is a queue, not the direct device write ADR 0008 describes, and it can surface a driver dialog.
2. **GPL USB plugin** (`flutter_esc_pos_usb_universal`). Rejected: GPL-3 is incompatible with the closed-source merchant clients.
3. **Owned Dart FFI / POSIX write.** Chosen. Windows calls `CreateFileW` / `WriteFile` on usbprint.sys (`\\.\USB00n` or `GUID_DEVINTERFACE_USBPRINT`). Linux writes `/dev/usb/lp*` and USB-serial nodes, matching the Linux arm of `reference/legacy-tauri-desktop/src-tauri/src/printer.rs`. macOS writes USB-serial callout nodes only.

`EnumPrintersW` is used only to label a Windows port. The byte path does not call `StartDocPrinter` or `WritePrinter`.

## Consequences

- `packages/muqtaren_print` `PrinterTransport` sends USB bytes through `UsbRawPort`. Mock and TCP behaviour stay. An empty or missing USB path throws `PrinterTransportException` instead of succeeding.
- Windows is the primary host and is 64-bit only. Linux needs permission to open the device node (usually the `lp` group). macOS USB printer-class devices (IOKit bulk OUT) are not implemented; use TCP `:9100` for those. The sandboxed macOS runner enables `network.client`, `device.usb`, and `device.serial`.
- No Windows printer is attached in CI. Unit tests cover path normalisation, POSIX node filtering, a file stand-in for the write, TCP, and mock. A merchant verifies a real USB printer manually from desktop settings.
- The legacy Tauri `printer.rs` file stays as the behaviour reference.
