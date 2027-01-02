import 'dart:convert';

import 'package:muqtaren_print/muqtaren_print.dart';
import 'package:test/test.dart';

void main() {
  test('mock transport records drawer kick bytes', () async {
    final transport = PrinterTransport();
    await transport.openCashDrawer(const MockPrinterTarget());
    expect(transport.mockLog, hasLength(1));
    expect(transport.mockLog.single, EscPos.cashDrawerKick);
  });

  test('receipt builder starts with ESC @ init', () {
    final bytes = EscPos.buildReceipt(
      const ReceiptPayload(
        storeName: 'متجر',
        invoiceNumber: 'INV-1',
        date: '2026-12-18',
        cashierName: 'أمين',
        items: [
          ReceiptItem(name: 'Item', quantity: 1, price: 10, total: 10),
        ],
        subtotal: 10,
        tax: 0,
        grandTotal: 10,
        paymentMethod: 'cash',
      ),
    );
    expect(bytes.take(2), EscPos.init);
  });

  test('sanitizeText strips control bytes while preserving Arabic and optional newlines', () {
    expect(
      EscPos.sanitizeText('قهوة\x1Bp\x00\x19\x7F\r\nعربية'),
      'قهوةpعربية',
    );
    expect(
      EscPos.sanitizeText('سطر1\x1B\r\nسطر2\x00', allowNewlines: true),
      'سطر1\nسطر2',
    );
  });

  test('buildReceipt strips injected ESC/POS control sequences from dynamic fields', () {
    final bytes = EscPos.buildReceipt(
      const ReceiptPayload(
        storeName: 'متجر\x1Bp\x00\x19\xFA',
        invoiceNumber: 'INV-1\x1DV\x41\x03',
        date: '2026-12-18\x07',
        cashierName: 'أمين\x7F',
        items: [
          ReceiptItem(
            name: 'Item\x1Bp\x00\x19\xFA\nEvil',
            quantity: 1,
            price: 10,
            total: 10,
          ),
        ],
        subtotal: 10,
        tax: 0,
        grandTotal: 10,
        paymentMethod: 'cash\x1B@',
        footerMessage: 'شكراً\nزورونا\x1Bp\x00\x19\xFA',
      ),
    );
    final decoded = utf8.decode(bytes, allowMalformed: true);
    expect(decoded, contains('متجرp\u00FA'));
    expect(decoded, contains('Invoice: INV-1VA\n'));
    expect(decoded, contains('Date: 2026-12-18\n'));
    expect(decoded, contains('Cashier: أمين\n'));
    expect(decoded, contains('Itemp\u00FAEvil'));
    expect(decoded, contains('(cash@)\n'));
    expect(decoded, contains('شكراً\nزوروناp\u00FA'));
    // Ensure no injected drawer-kick or cut sequence was copied from inputs.
    expect(_containsSequence(bytes, EscPos.cashDrawerKick), isFalse);
    expect(
      _countOccurrences(bytes, EscPos.feedAndCut),
      1,
      reason: 'only the trailing receipt cut command should be present',
    );
  });
}

int _countOccurrences(List<int> haystack, List<int> needle) {
  if (needle.isEmpty || needle.length > haystack.length) return 0;
  var count = 0;
  for (var i = 0; i <= haystack.length - needle.length; i++) {
    var match = true;
    for (var j = 0; j < needle.length; j++) {
      if (haystack[i + j] != needle[j]) {
        match = false;
        break;
      }
    }
    if (match) count++;
  }
  return count;
}

bool _containsSequence(List<int> haystack, List<int> needle) {
  if (needle.isEmpty || needle.length > haystack.length) return false;
  for (var i = 0; i <= haystack.length - needle.length; i++) {
    var match = true;
    for (var j = 0; j < needle.length; j++) {
      if (haystack[i + j] != needle[j]) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}
