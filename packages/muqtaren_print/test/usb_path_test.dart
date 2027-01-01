import 'package:muqtaren_print/muqtaren_print.dart';
import 'package:muqtaren_print/src/usb/usb_path.dart';
import 'package:muqtaren_print/src/usb/windows_usbprint.dart';
import 'package:test/test.dart';

void main() {
  test('normalizes allowed USB printer paths and rejects unsafe paths', () {
    const usbPrintInterface =
        r'\\?\usb#vid_04b8&pid_0202#5&1a2b3c4d&0&1#{28d78fad-5a12-11d1-ae5b-0000f803a8c2}';

    expect(
      normalizeUsbDevicePath(' USB001 ', operatingSystem: 'windows'),
      r'\\.\USB001',
    );
    expect(
      normalizeUsbDevicePath(r'.\TMUSB002', operatingSystem: 'windows'),
      r'\\.\TMUSB002',
    );
    expect(
      normalizeUsbDevicePath(r'\\.\USB001', operatingSystem: 'windows'),
      r'\\.\USB001',
    );
    expect(
      normalizeUsbDevicePath(r'\\.\ESDPRT001', operatingSystem: 'windows'),
      r'\\.\ESDPRT001',
    );
    expect(
      normalizeUsbDevicePath(r'\\.\DOT4_001', operatingSystem: 'windows'),
      r'\\.\DOT4_001',
    );
    expect(
      normalizeUsbDevicePath(usbPrintInterface, operatingSystem: 'windows'),
      usbPrintInterface,
    );
    expect(
      normalizeUsbDevicePath('/dev/usb/lp0', operatingSystem: 'linux'),
      '/dev/usb/lp0',
    );
    expect(
      normalizeUsbDevicePath('/dev/lp1', operatingSystem: 'linux'),
      '/dev/lp1',
    );
    expect(
      normalizeUsbDevicePath('/dev/ttyUSB0', operatingSystem: 'linux'),
      '/dev/ttyUSB0',
    );
    expect(
      normalizeUsbDevicePath('/dev/ttyACM0', operatingSystem: 'linux'),
      '/dev/ttyACM0',
    );
    expect(
      normalizeUsbDevicePath('/dev/cu.usbserial-1', operatingSystem: 'macos'),
      '/dev/cu.usbserial-1',
    );

    // Reject empty, control characters, UNC shares, traversal, and arbitrary files.
    for (final bad in [
      '  ',
      '/etc/passwd',
      '/tmp/lp0',
      '/dev/sda',
      '/dev/usb/../lp0',
      '/dev/usb/lp0\n',
      '/dev/usb/lp0\u0000',
      'usb/lp0',
    ]) {
      expect(
        () => normalizeUsbDevicePath(bad, operatingSystem: 'linux'),
        throwsA(isA<PrinterTransportException>()),
        reason: 'expected linux to reject $bad',
      );
    }

    for (final bad in [
      r'\\attacker-host\share\printer',
      r'\\192.168.1.5\ipc$',
      r'\\.\C:\Windows\System32\evil.txt',
      r'C:\Users\cashier\receipt.txt',
      r'\\.\PhysicalDrive0',
      r'\\.\COM1',
      r'COM1',
      r'\\?\usb#vid_04b8',
      r'\\?\usb#vid_04b8&pid_0202#..\x#{28d78fad-5a12-11d1-ae5b-0000f803a8c2}',
      'USB001\x1B',
    ]) {
      expect(
        () => normalizeUsbDevicePath(bad, operatingSystem: 'windows'),
        throwsA(isA<PrinterTransportException>()),
        reason: 'expected windows to reject $bad',
      );
    }

    expect(
      () => normalizeUsbDevicePath(
        '/dev/cu.usb..escape',
        operatingSystem: 'macos',
      ),
      throwsA(isA<PrinterTransportException>()),
    );
    expect(
      () => normalizeUsbDevicePath('/tmp/usb', operatingSystem: 'macos'),
      throwsA(isA<PrinterTransportException>()),
    );
  });

  test('decodes a Windows multi-string and keeps raw printer DOS names', () {
    final units = <int>[
      ...'USB001'.codeUnits,
      0,
      ...'COM1'.codeUnits,
      0,
      ...'TMUSB001'.codeUnits,
      0,
      0,
    ];
    final names = decodeWideMultiSz(units);
    expect(names, ['USB001', 'COM1', 'TMUSB001']);
    expect(names.where(rawPrinterDosName.hasMatch), ['USB001', 'TMUSB001']);
  });

  test('linux device names skip disks and keep usblp plus usb-serial', () {
    final devices = devicesFromDevEntries(
      devDirectory: '/dev',
      devNames: ['lp0', 'loop0', 'ttyUSB0', 'tty', 'sda', 'ttyACM2'],
      usbSubdirNames: ['lp1', 'other'],
      operatingSystem: 'linux',
    );
    expect(devices.map((device) => device.path), [
      '/dev/lp0',
      '/dev/ttyUSB0',
      '/dev/ttyACM2',
      '/dev/usb/lp1',
    ]);
    expect(devices.first.kind, UsbPrinterKind.usbPrint);
    expect(devices[1].kind, UsbPrinterKind.usbSerial);
  });

  test('macos keeps callout nodes and drops the tty twin', () {
    final devices = devicesFromDevEntries(
      devDirectory: '/dev',
      devNames: [
        'cu.usbserial-1',
        'tty.usbserial-1',
        'cu.Bluetooth-Incoming-Port',
        'tty.usbmodem123',
      ],
      usbSubdirNames: const [],
      operatingSystem: 'macos',
    );
    expect(devices.map((device) => device.path), [
      '/dev/cu.usbserial-1',
      '/dev/tty.usbmodem123',
    ]);
    expect(
      devices.every((device) => device.kind == UsbPrinterKind.usbSerial),
      isTrue,
    );
  });

  test('64-bit USB print ABI matches Win32 structure sizes', () {
    expect(UsbPrintAbi.pointerSize, 8);
    expect(UsbPrintAbi.guidSize, 16);
    expect(UsbPrintAbi.deviceInterfaceDataSize, 32);
    expect(UsbPrintAbi.devinfoDataSize, 32);
    expect(UsbPrintAbi.detailCbSize, 8);
    expect(UsbPrintAbi.printerInfo5Size, 32);
  });

  test('platform summaries name the Windows, Linux, and macOS limits', () {
    expect(UsbPlatformLimits.summary('windows'), contains('CreateFile'));
    expect(UsbPlatformLimits.summary('windows'), contains('No print dialog'));
    expect(UsbPlatformLimits.summary('linux'), contains('/dev/usb/lp'));
    expect(UsbPlatformLimits.summary('macos'), contains('IOKit'));
  });
}
