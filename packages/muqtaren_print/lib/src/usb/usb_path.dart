import '../printer_exception.dart';
import 'usb_printer_device.dart';

/// DOS device names created by usbprint.sys and common vendor USB port drivers.
final RegExp rawPrinterDosName = RegExp(
  r'^(USB\d+|ESDPRT\d+|TMUSB\d+|DOT4_\d+)$',
  caseSensitive: false,
);

/// `USB001` → `\\.\USB001` on Windows. Other platforms keep the trimmed path.
String normalizeUsbDevicePath(String raw, {required String operatingSystem}) {
  final path = raw.trim();
  if (path.isEmpty) {
    throw PrinterTransportException('USB printer path is empty');
  }
  if (path.contains('\u0000') || path.contains('\n') || path.contains('\r')) {
    throw PrinterTransportException(
      'USB printer path contains a control character',
    );
  }
  if (operatingSystem != 'windows') return path;
  if (path.startsWith(r'\\')) return path;
  final stripped = path.startsWith(r'.\') ? path.substring(2) : path;
  if (RegExp(r'^[A-Za-z][\w.-]*$').hasMatch(stripped)) {
    return '\\\\.\\$stripped';
  }
  return path;
}

/// Splits a Windows multi-string (UTF-16 code units, double-NUL terminated).
List<String> decodeWideMultiSz(List<int> units) {
  final names = <String>[];
  final current = StringBuffer();
  for (final unit in units) {
    if (unit == 0) {
      if (current.isEmpty) break;
      names.add(current.toString());
      current.clear();
      continue;
    }
    current.writeCharCode(unit);
  }
  if (current.isNotEmpty) names.add(current.toString());
  return names;
}

/// Pure directory-name → device mapping used by the POSIX scanner.
List<UsbPrinterDevice> devicesFromDevEntries({
  required String devDirectory,
  required List<String> devNames,
  required List<String> usbSubdirNames,
  required String operatingSystem,
}) {
  final devices = <UsbPrinterDevice>[];
  final seen = <String>{};

  void add(String path, String name, UsbPrinterKind kind) {
    if (!seen.add(path)) return;
    devices.add(UsbPrinterDevice(path: path, name: name, kind: kind));
  }

  if (operatingSystem == 'linux') {
    for (final name in devNames) {
      if (RegExp(r'^lp\d+$').hasMatch(name)) {
        add('$devDirectory/$name', 'USB $name', UsbPrinterKind.usbPrint);
      } else if (RegExp(r'^tty(USB|ACM)\d+$').hasMatch(name)) {
        add(
          '$devDirectory/$name',
          'USB serial $name',
          UsbPrinterKind.usbSerial,
        );
      }
    }
    for (final name in usbSubdirNames) {
      if (RegExp(r'^lp\d+$').hasMatch(name)) {
        add('$devDirectory/usb/$name', 'USB $name', UsbPrinterKind.usbPrint);
      }
    }
    return devices;
  }

  if (operatingSystem == 'macos') {
    final callout = devNames.where((name) => name.startsWith('cu.usb')).toSet();
    for (final name in devNames) {
      if (!name.startsWith('cu.usb') && !name.startsWith('tty.usb')) continue;
      if (name.startsWith('tty.') &&
          callout.contains('cu.${name.substring(4)}')) {
        continue;
      }
      add('$devDirectory/$name', name, UsbPrinterKind.usbSerial);
    }
  }
  return devices;
}
