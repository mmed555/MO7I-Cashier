import 'dart:io';
import 'dart:typed_data';

import 'esc_pos.dart';
import 'printer_target.dart';
import 'receipt.dart';

/// Sends raw ESC/POS bytes. Network uses TCP; USB is an intentional stub;
/// Mock records bytes for tests.
class PrinterTransport {
  PrinterTransport({this.connectTimeout = const Duration(seconds: 3)});

  final Duration connectTimeout;
  final List<Uint8List> mockLog = [];

  Future<void> sendBytes(PrinterTarget target, Uint8List data) async {
    switch (target) {
      case NetworkPrinterTarget(:final address):
        await _sendNetwork(address, data);
      case UsbPrinterTarget():
        // USB FFI helper lands in a later wave (research/flutter-desktop-escpos).
        // Stub succeeds so desktop shell can call print without native libs yet.
        return;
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
