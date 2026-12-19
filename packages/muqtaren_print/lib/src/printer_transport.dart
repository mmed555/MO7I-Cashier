import 'dart:io';
import 'dart:typed_data';

import 'esc_pos.dart';
import 'printer_exception.dart';
import 'printer_target.dart';
import 'receipt.dart';
import 'usb/usb_raw_port.dart';

/// Sends raw ESC/POS bytes. Network uses TCP `:9100`; USB writes the device
/// node; Mock records bytes for tests.
class PrinterTransport {
  PrinterTransport({
    this.connectTimeout = const Duration(seconds: 3),
    UsbRawPort? usbPort,
  }) : _usbPort = usbPort ?? PlatformUsbRawPort();

  final Duration connectTimeout;
  final UsbRawPort _usbPort;
  final List<Uint8List> mockLog = [];

  Future<void> sendBytes(PrinterTarget target, Uint8List data) async {
    switch (target) {
      case NetworkPrinterTarget(:final address):
        await _sendNetwork(address, data);
      case UsbPrinterTarget(:final path):
        final trimmed = path.trim();
        if (trimmed.isEmpty) {
          throw PrinterTransportException('USB printer path is empty');
        }
        await _usbPort.write(trimmed, data);
      case MockPrinterTarget():
        mockLog.add(Uint8List.fromList(data));
    }
  }

  Future<void> printReceipt(PrinterTarget target, ReceiptPayload payload) {
    return sendBytes(target, EscPos.buildReceipt(payload));
  }

  Future<void> openCashDrawer(PrinterTarget target) {
    return sendBytes(target, EscPos.cashDrawerKick);
  }

  Future<void> _sendNetwork(String address, Uint8List data) async {
    final parts = address.split(':');
    if (parts.length != 2) {
      throw FormatException('Expected host:port, got $address');
    }
    final host = parts[0];
    final port = int.parse(parts[1]);
    final socket = await Socket.connect(host, port, timeout: connectTimeout);
    try {
      socket.add(data);
      await socket.flush();
    } finally {
      await socket.close();
    }
  }
}
