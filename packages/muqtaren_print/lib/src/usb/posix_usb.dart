import 'dart:io';
import 'dart:typed_data';

import '../printer_exception.dart';
import 'usb_path.dart';
import 'usb_printer_device.dart';

/// Lists Linux usblp / USB-serial nodes, or macOS USB-serial callout nodes.
List<UsbPrinterDevice> scanPosixUsbPrinters({
  Directory? devRoot,
  String? operatingSystem,
}) {
  final os = operatingSystem ?? Platform.operatingSystem;
  if (os != 'linux' && os != 'macos') return const [];
  final dev = devRoot ?? Directory('/dev');
  if (!dev.existsSync()) return const [];

  final devNames = <String>[];
  final usbNames = <String>[];
  late final List<FileSystemEntity> entries;
  try {
    entries = dev.listSync(followLinks: false);
  } on FileSystemException catch (error) {
    throw PrinterTransportException(
      'Could not list USB printers in ${dev.path}: ${error.message}',
    );
  }

  for (final entity in entries) {
    final name = _baseName(entity.path);
    if (name.isEmpty) continue;
    if (entity is Directory && name == 'usb') {
      try {
        for (final child in entity.listSync(followLinks: false)) {
          final childName = _baseName(child.path);
          if (childName.isNotEmpty) usbNames.add(childName);
        }
      } on FileSystemException {
        continue;
      }
      continue;
    }
    if (entity is Directory) continue;
    devNames.add(name);
  }

  return devicesFromDevEntries(
    devDirectory: dev.path,
    devNames: devNames,
    usbSubdirNames: usbNames,
    operatingSystem: os,
  );
}

/// Raw write to a validated USB printer device node. Mirrors the Linux arm of legacy `printer.rs`.
Future<void> writePosixDevice(
  String path,
  Uint8List data, {
  String? operatingSystem,
}) async {
  final os = operatingSystem ?? Platform.operatingSystem;
  final validated = validateUsbDevicePath(path, operatingSystem: os);
  final kind = FileSystemEntity.typeSync(validated, followLinks: false);
  if (kind == FileSystemEntityType.link) {
    throw PrinterTransportException(
      'USB printer path must not be a symlink: $validated',
    );
  }
  if (kind == FileSystemEntityType.directory) {
    throw PrinterTransportException(
      'USB printer path is a directory: $validated',
    );
  }
  if (kind == FileSystemEntityType.notFound) {
    throw PrinterTransportException(
      "Could not open USB printer at '$validated'",
    );
  }
  RandomAccessFile? handle;
  try {
    handle = await File(validated).open(mode: FileMode.writeOnly);
    await handle.writeFrom(data);
    await handle.flush();
  } on FileSystemException catch (error) {
    throw PrinterTransportException(
      "Could not open USB printer at '$validated': ${error.message}",
    );
  } finally {
    await handle?.close();
  }
}

String _baseName(String path) {
  final normalized = path.replaceAll('\\', '/');
  final parts = normalized.split('/');
  for (var i = parts.length - 1; i >= 0; i--) {
    if (parts[i].isNotEmpty) return parts[i];
  }
  return path;
}
