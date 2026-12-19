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
}
