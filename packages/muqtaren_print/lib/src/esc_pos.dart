import 'dart:convert';
import 'dart:typed_data';

import 'receipt.dart';

/// ESC/POS byte builders — parity with `printer.rs` EscPos constants.
class EscPos {
  static final Uint8List init = Uint8List.fromList([0x1B, 0x40]);
  static final Uint8List alignCenter = Uint8List.fromList([0x1B, 0x61, 0x01]);
  static final Uint8List alignLeft = Uint8List.fromList([0x1B, 0x61, 0x00]);
  static final Uint8List alignRight = Uint8List.fromList([0x1B, 0x61, 0x02]);
  static final Uint8List boldOn = Uint8List.fromList([0x1B, 0x45, 0x01]);
  static final Uint8List boldOff = Uint8List.fromList([0x1B, 0x45, 0x00]);
  static final Uint8List doubleSize = Uint8List.fromList([0x1D, 0x21, 0x11]);
  static final Uint8List normalSize = Uint8List.fromList([0x1D, 0x21, 0x00]);
  static final Uint8List feedAndCut = Uint8List.fromList([0x1D, 0x56, 0x41, 0x03]);
  static final Uint8List cashDrawerKick =
      Uint8List.fromList([0x1B, 0x70, 0x00, 0x19, 0xFA]);

  /// Strips ASCII C0 (`< 0x20`), DEL (`0x7F`), and C1 (`0x80..0x9F`) control
  /// characters from dynamic receipt fields to prevent ESC/POS command injection
  /// (e.g., `ESC p` cash-drawer kick or `GS V` paper cut via a product name).
  ///
  /// When [allowNewlines] is true, LF (`0x0A`) is preserved.
  static String sanitizeText(String input, {bool allowNewlines = false}) {
    final buffer = StringBuffer();
    for (final unit in input.codeUnits) {
      if (allowNewlines && unit == 0x0A) {
        buffer.writeCharCode(unit);
        continue;
      }
      if (unit < 0x20 || unit == 0x7F || (unit >= 0x80 && unit <= 0x9F)) {
        continue;
      }
      buffer.writeCharCode(unit);
    }
    return buffer.toString();
  }

  static Uint8List buildReceipt(ReceiptPayload payload) {
    final buffer = BytesBuilder();
    buffer.add(init);
    buffer.add(alignCenter);
    buffer.add(doubleSize);
    buffer.add(boldOn);
    buffer.add(utf8.encode(sanitizeText(payload.storeName)));
    buffer.addByte(0x0A);
    buffer.add(normalSize);
    buffer.add(boldOff);
    buffer.add(utf8.encode(
      'Invoice: ${sanitizeText(payload.invoiceNumber)}\n'
      'Date: ${sanitizeText(payload.date)}\n'
      'Cashier: ${sanitizeText(payload.cashierName)}\n',
    ));
    buffer.add(utf8.encode('--------------------------------\n'));
    buffer.add(alignLeft);
    for (final item in payload.items) {
      buffer.add(utf8.encode(
        '${sanitizeText(item.name)} x${item.quantity} ${item.total.toStringAsFixed(2)}\n',
      ));
    }
    buffer.add(utf8.encode('--------------------------------\n'));
    buffer.add(alignRight);
    buffer.add(boldOn);
    buffer.add(utf8.encode(
      'TOTAL: ${payload.grandTotal.toStringAsFixed(2)} (${sanitizeText(payload.paymentMethod)})\n',
    ));
    buffer.add(boldOff);
    buffer.add(alignCenter);
    final footer = payload.footerMessage;
    if (footer != null) {
      buffer.add(utf8.encode(sanitizeText(footer, allowNewlines: true)));
      buffer.addByte(0x0A);
    }
    buffer.add(utf8.encode('\n\n'));
    buffer.add(feedAndCut);
    return buffer.toBytes();
  }
}
