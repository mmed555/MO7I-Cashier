import '../printer_exception.dart';
import 'usb_printer_device.dart';

/// DOS device names created by usbprint.sys and common vendor USB port drivers.
final RegExp rawPrinterDosName = RegExp(
  r'^(USB\d+|ESDPRT\d+|TMUSB\d+|DOT4_\d+)$',
  caseSensitive: false,
);

/// Strict allowlist for Windows usbprint DOS device paths (e.g. `\\.\USB001`).
final RegExp windowsDosDevicePathAllowlist = RegExp(
  r'^\\\\\.\\(?:USB\d+|ESDPRT\d+|TMUSB\d+|DOT4_\d+)$',
  caseSensitive: false,
);

/// Strict allowlist for Windows `GUID_DEVINTERFACE_USBPRINT` device paths.
final RegExp windowsUsbInterfacePathAllowlist = RegExp(
  r'^\\\\\?\\usb#[A-Za-z0-9_.-]+(?:&[A-Za-z0-9_.-]+)*#[A-Za-z0-9_.-]+(?:&[A-Za-z0-9_.-]+)*#\{28d78fad-5a12-11d1-ae5b-0000f803a8c2\}$',
  caseSensitive: false,
);

/// Strict allowlist for Linux usblp / USB-serial device nodes.
final RegExp linuxDevicePathAllowlist = RegExp(
  r'^/dev/(?:usb/lp\d+|lp\d+|tty(?:USB|ACM)\d+)$',
);

/// Strict allowlist for macOS USB-serial callout / tty device nodes.
final RegExp macosDevicePathAllowlist = RegExp(
  r'^/dev/(?:cu|tty)\.usb[A-Za-z0-9._-]+$',
);

final RegExp _controlCharPattern = RegExp(r'[\x00-\x1F\x7F]');

/// Returns true iff [path] matches the OS-specific USB printer device allowlist.
///
/// Rejects arbitrary filesystem paths, relative traversal (`..`), and Windows
/// UNC network shares (`\\host\share`) to prevent file overwrite and SMB/NTLM
/// credential leakage (MO7I-SEC-026 / CWE-22, CWE-73).
bool isAllowedUsbDevicePath(String path, {required String operatingSystem}) {
  if (path.isEmpty) return false;
  if (_controlCharPattern.hasMatch(path)) return false;
  if (path.contains('..')) return false;

  switch (operatingSystem) {
    case 'windows':
      return windowsDosDevicePathAllowlist.hasMatch(path) ||
          windowsUsbInterfacePathAllowlist.hasMatch(path);
    case 'linux':
      return linuxDevicePathAllowlist.hasMatch(path);
    case 'macos':
      return macosDevicePathAllowlist.hasMatch(path);
    default:
      return false;
  }
}

/// Throws [PrinterTransportException] unless [path] passes the OS allowlist.
String validateUsbDevicePath(String path, {required String operatingSystem}) {
  if (!isAllowedUsbDevicePath(path, operatingSystem: operatingSystem)) {
    throw PrinterTransportException(
      "Rejected invalid or unsafe USB printer path '$path' for $operatingSystem",
    );
  }
  return path;
}

/// `USB001` → `\\.\USB001` on Windows, then strictly validates against the OS
/// USB printer device allowlist.
String normalizeUsbDevicePath(String raw, {required String operatingSystem}) {
  final path = raw.trim();
  if (path.isEmpty) {
    throw PrinterTransportException('USB printer path is empty');
  }
  if (_controlCharPattern.hasMatch(path)) {
    throw PrinterTransportException(
      'USB printer path contains a control character',
    );
  }
  if (operatingSystem == 'windows') {
    final stripped = path.startsWith(r'.\') ? path.substring(2) : path;
    final candidate =
        (!path.startsWith(r'\\') && rawPrinterDosName.hasMatch(stripped))
        ? '\\\\.\\$stripped'
        : path;
    return validateUsbDevicePath(candidate, operatingSystem: operatingSystem);
  }
  return validateUsbDevicePath(path, operatingSystem: operatingSystem);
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
