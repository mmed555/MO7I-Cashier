import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:muqtaren_print/muqtaren_print.dart';
import 'package:muqtaren_print/src/usb/posix_usb.dart';
import 'package:test/test.dart';

void main() {
  test(
    'network transport writes bytes to the TCP port and skips the mock log',
    () async {
      final server = await ServerSocket.bind(InternetAddress.loopbackIPv4, 0);
      final received = <int>[];
      final done = Completer<void>();
      server.listen((socket) {
        socket.listen(
          received.addAll,
          onDone: () {
            if (!done.isCompleted) done.complete();
          },
          onError: (Object error, StackTrace stack) {
            if (!done.isCompleted) done.completeError(error, stack);
          },
        );
      });
      addTearDown(server.close);

      final transport = PrinterTransport();
      final data = Uint8List.fromList([0x1B, 0x40, 0x41]);
      await transport.sendBytes(
        NetworkPrinterTarget('127.0.0.1:${server.port}'),
        data,
      );
      await done.future.timeout(const Duration(seconds: 2));

      expect(received, data);
      expect(transport.mockLog, isEmpty);
    },
  );

  test('network transport still rejects a host without a port', () async {
    final transport = PrinterTransport();
    expect(
      () => transport.sendBytes(
        const NetworkPrinterTarget('printer'),
        Uint8List(0),
      ),
      throwsFormatException,
    );
  });

  test('usb transport sends drawer bytes through the injected port', () async {
    final port = _RecordingPort();
    final transport = PrinterTransport(usbPort: port);
    await transport.openCashDrawer(const UsbPrinterTarget(r'\\.\USB001'));
    expect(port.writes, hasLength(1));
    expect(port.writes.single.$1, r'\\.\USB001');
    expect(port.writes.single.$2, EscPos.cashDrawerKick);
    expect(transport.mockLog, isEmpty);
  });

  test('usb transport rejects an empty path before opening a device', () async {
    final port = _RecordingPort();
    final transport = PrinterTransport(usbPort: port);
    expect(
      () => transport.sendBytes(const UsbPrinterTarget('   '), Uint8List(1)),
      throwsA(isA<PrinterTransportException>()),
    );
    expect(port.writes, isEmpty);
  });

  test('usb transport surfaces port failures', () async {
    final transport = PrinterTransport(usbPort: _ThrowingPort());
    expect(
      () => transport.sendBytes(
        const UsbPrinterTarget(r'\\.\USB001'),
        Uint8List.fromList([1]),
      ),
      throwsA(
        isA<PrinterTransportException>().having(
          (error) => error.message,
          'message',
          'device busy',
        ),
      ),
    );
  });

  test('posix write rejects arbitrary non-device file paths', () async {
    final dir = await Directory.systemTemp.createTemp('muqtaren-usb');
    addTearDown(() => dir.delete(recursive: true));
    final file = File('${dir.path}/lp0');
    await file.create();
    final data = Uint8List.fromList([0x1B, 0x40]);
    expect(
      () => writePosixDevice(file.path, data, operatingSystem: 'linux'),
      throwsA(isA<PrinterTransportException>()),
    );
    expect(await file.readAsBytes(), isEmpty);
  });

  test('posix write reports a missing allowlisted device', () async {
    expect(
      () => writePosixDevice(
        '/dev/usb/lp999',
        Uint8List.fromList([1]),
        operatingSystem: 'linux',
      ),
      throwsA(isA<PrinterTransportException>()),
    );
  });

  test('platform port rejects an arbitrary file path on this host', () async {
    final dir = await Directory.systemTemp.createTemp('muqtaren-usb-port');
    addTearDown(() => dir.delete(recursive: true));
    final file = File('${dir.path}/lp0');
    await file.create();
    final data = Uint8List.fromList(EscPos.cashDrawerKick);
    expect(
      () => PlatformUsbRawPort().write(file.path, data),
      throwsA(isA<PrinterTransportException>()),
    );
    expect(await file.readAsBytes(), isEmpty);
  });

  test('a Windows device path is not opened on a non-Windows host', () async {
    if (Platform.isWindows) return;
    expect(
      () => PlatformUsbRawPort().write(r'\\.\USB001', Uint8List.fromList([1])),
      throwsA(isA<PrinterTransportException>()),
    );
  });

  test('posix scan keeps usblp and usb-serial nodes', () async {
    final dev = await Directory.systemTemp.createTemp('muqtaren-dev');
    addTearDown(() => dev.delete(recursive: true));
    await Directory('${dev.path}/usb').create();
    await File('${dev.path}/lp0').create();
    await File('${dev.path}/loop0').create();
    await File('${dev.path}/ttyUSB1').create();
    await File('${dev.path}/usb/lp0').create();
    await File('${dev.path}/usb/other').create();

    final devices = scanPosixUsbPrinters(
      devRoot: dev,
      operatingSystem: 'linux',
    );
    expect(
      devices.map((device) => device.path),
      containsAll([
        '${dev.path}/lp0',
        '${dev.path}/ttyUSB1',
        '${dev.path}/usb/lp0',
      ]),
    );
    expect(
      devices.map((device) => device.path),
      isNot(contains('${dev.path}/loop0')),
    );
    expect(
      devices.map((device) => device.path),
      isNot(contains('${dev.path}/usb/other')),
    );
  });

  test('enumerate on this host returns a list', () async {
    final devices = await PlatformUsbRawPort().enumerate();
    expect(devices, isA<List<UsbPrinterDevice>>());
  });
}

class _RecordingPort implements UsbRawPort {
  final writes = <(String, Uint8List)>[];

  @override
  Future<List<UsbPrinterDevice>> enumerate() async => const [];

  @override
  Future<void> write(String path, Uint8List data) async {
    writes.add((path, Uint8List.fromList(data)));
  }
}

class _ThrowingPort implements UsbRawPort {
  @override
  Future<List<UsbPrinterDevice>> enumerate() async => const [];

  @override
  Future<void> write(String path, Uint8List data) async {
    throw PrinterTransportException('device busy');
  }
}
