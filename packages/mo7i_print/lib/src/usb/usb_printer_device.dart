/// How a discovered USB node accepts raw ESC/POS bytes.
enum UsbPrinterKind {
  /// Windows usbprint.sys (`USB001`) or Linux usblp (`/dev/usb/lp0`).
  usbPrint,

  /// USB-serial node (`/dev/ttyUSB0`, `/dev/cu.usbserial*`).
  usbSerial,
}

/// One enumerable raw-print target. [path] is what [UsbPrinterTarget] stores.
class UsbPrinterDevice {
  const UsbPrinterDevice({
    required this.path,
    required this.name,
    this.kind = UsbPrinterKind.usbPrint,
  });

  final String path;
  final String name;
  final UsbPrinterKind kind;

  @override
  bool operator ==(Object other) =>
      other is UsbPrinterDevice &&
      other.path == path &&
      other.name == name &&
      other.kind == kind;

  @override
  int get hashCode => Object.hash(path, name, kind);
}

/// Host limits for the owned USB transport. Windows is the primary path.
abstract final class UsbPlatformLimits {
  static String summary(String operatingSystem) {
    switch (operatingSystem) {
      case 'windows':
        return 'Direct raw write through usbprint.sys '
            '(CreateFile/WriteFile on \\\\.\\USB00n or the USBPRINT device '
            'interface). No print dialog and no spooler WritePrinter call.';
      case 'linux':
        return 'Direct write to /dev/usb/lp* (usblp) and USB-serial nodes '
            '(/dev/ttyUSB*, /dev/ttyACM*). The process must be allowed to '
            'open the node (typically membership in the lp group).';
      case 'macos':
        return 'Best-effort write to USB-serial device nodes (/dev/cu.usb*). '
            'USB printer-class devices (IOKit bulk OUT) are not implemented; '
            'use a network printer on TCP :9100 for those.';
      default:
        return 'USB printing is not supported on $operatingSystem.';
    }
  }
}
