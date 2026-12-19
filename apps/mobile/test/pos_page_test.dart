import 'package:flutter_test/flutter_test.dart';
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:muqtaren_mobile/auth/sanctum_auth.dart';
import 'package:muqtaren_pos/muqtaren_pos.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';

void main() {
  testWidgets('POS page loads demo catalog and adds to cart', (tester) async {
    var queuedSales = 0;
    final queue = SyncQueueManager(
      tenantId: 1,
      terminalId: 'TEST-MOB',
      storage: MemorySyncStorageAdapter(),
    );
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
                userName: 'tester',
                userEmail: 't@example.com',
              ),
              syncQueue: queue,
              productsClient: client,
              onSaleQueued: (_) async {
                queuedSales += 1;
              },
            ),
          ),
        ),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text('نقطة البيع'), findsOneWidget);
    expect(find.textContaining('كتالوج تجريبي'), findsOneWidget);
    expect(find.textContaining('مياه معدنية'), findsOneWidget);

    await tester.tap(find.textContaining('مياه معدنية'));
    await tester.pumpAndSettle();

    // Multi-unit sheet → pick base unit
    expect(find.textContaining('اختر الوحدة'), findsOneWidget);
    await tester.tap(find.text('قطعة').last);
    await tester.pumpAndSettle();

    expect(find.text('السلة'), findsOneWidget);
    expect(find.text('نقدي'), findsOneWidget);

    await tester.tap(find.text('نقدي'));
    await tester.pumpAndSettle();

    final stats = await queue.getStats();
    expect(stats.pending, 1);
    expect(queuedSales, 1);
    expect(find.textContaining('معلّق: 1'), findsOneWidget);
  });
}
