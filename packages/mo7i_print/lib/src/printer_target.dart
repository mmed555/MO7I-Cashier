/// Mirrors legacy Tauri `PrinterTarget` (see `reference/legacy-tauri-desktop`).
sealed class PrinterTarget {
  const PrinterTarget();
}

class NetworkPrinterTarget extends PrinterTarget {
  const NetworkPrinterTarget(this.address);

  /// e.g. `192.168.1.200:9100`
  final String address;
}

class UsbPrinterTarget extends PrinterTarget {
  const UsbPrinterTarget(this.path);

  /// Windows `USB001` / `\\.\USB001`, a USBPRINT interface path, or a
  /// POSIX node such as `/dev/usb/lp0`.
  final String path;
}

class MockPrinterTarget extends PrinterTarget {
  const MockPrinterTarget();
}
