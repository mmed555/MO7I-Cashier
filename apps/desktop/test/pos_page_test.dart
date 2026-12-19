import 'package:flutter_test/flutter_test.dart';
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:muqtaren_cashier/auth/sanctum_auth.dart';
import 'package:muqtaren_pos/muqtaren_pos.dart';
import 'package:muqtaren_print/muqtaren_print.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';

void main() {
  testWidgets('desktop POS cash sale prints receipt and kicks drawer', (
    tester,
  ) async {
    final queue = SyncQueueManager(
      tenantId: 1,
      terminalId: 'TEST-DESK',
      storage: MemorySyncStorageAdapter(),
    );
    final transport = PrinterTransport();
    var printCalls = 0;
    var queuedSales = 0;

    final client = ProductsClient(
      baseUrl: 'http://example.test/api',
      token: 'stub',
      tenantId: 1,
      httpClient: MockClient((_) async {
        throw Exception('unreachable');
      }),
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        locale: const Locale('ar'),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: PosPage(
              session: const SanctumSession(
                token: 'stub',
                tenantId: 1,
                userName: 'cashier',
                userEmail: 'c@example.com',
              ),
              syncQueue: queue,
              productsClient: client,
              onSaleQueued: (_) async {
                queuedSales += 1;
              },
              onCashSaleSuccess: (result) async {
                printCalls += 1;
                await transport.printReceipt(
                  const MockPrinterTarget(),
                  ReceiptPayload(
                    storeName: 'مُقْتَرِن',
                    invoiceNumber: result.invoiceNumber,
                    date: 'now',
                    cashierName: 'cashier',
                    items: const [],
                    subtotal: result.totals.subtotal,
                    tax: result.totals.taxTotal,
                    grandTotal: result.totals.grandTotal,
                    paymentMethod: 'cash',
                  ),
                );
                await transport.openCashDrawer(const MockPrinterTarget());
              },
            ),
          ),
        ),
      ),
    );

    await tester.pumpAndSettle();
    expect(find.text('نقطة البيع'), findsOneWidget);

    await tester.tap(find.textContaining('خبز بلدي'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('نقدي'));
    await tester.pumpAndSettle();

    expect(printCalls, 1);
    expect(queuedSales, 1);
    expect(transport.mockLog.length, 2); // receipt + drawer
    expect((await queue.getStats()).pending, 1);
  });
}
