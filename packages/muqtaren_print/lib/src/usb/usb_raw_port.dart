import 'dart:io';
import 'dart:typed_data';

import '../printer_exception.dart';
import 'posix_usb.dart';
import 'usb_path.dart';
import 'usb_printer_device.dart';
import 'windows_usbprint.dart';

/// Raw USB byte port. Tests inject a fake; desktop uses [PlatformUsbRawPort].
abstract class UsbRawPort {
  Future<List<UsbPrinterDevice>> enumerate();

  Future<void> write(String path, Uint8List data);
}

typedef UsbDeviceLister = Future<List<UsbPrinterDevice>> Function();

/// Enumerate USB raw-print targets on the current desktop host.
Future<List<UsbPrinterDevice>> listUsbPrinters() {
  return PlatformUsbRawPort().enumerate();
}

class PlatformUsbRawPort implements UsbRawPort {
  PlatformUsbRawPort({WindowsUsbPrint? windows})
    : _windows = windows ?? WindowsUsbPrint();

  final WindowsUsbPrint _windows;

  @override
  Future<List<UsbPrinterDevice>> enumerate() async {
    if (Platform.isWindows) return _windows.enumerate();
    if (Platform.isLinux || Platform.isMacOS) {
      return scanPosixUsbPrinters();
    }
    throw PrinterTransportException(
      UsbPlatformLimits.summary(Platform.operatingSystem),
    );
  }

  @override
  Future<void> write(String path, Uint8List data) async {
    final normalized = normalizeUsbDevicePath(
      path,
      operatingSystem: Platform.operatingSystem,
    );
    if (Platform.isWindows) {
      _windows.write(normalized, data);
      return;
    }
    if (Platform.isLinux || Platform.isMacOS) {
      await writePosixDevice(normalized, data);
      return;
    }
    throw PrinterTransportException(
      UsbPlatformLimits.summary(Platform.operatingSystem),
    );
  }
}
