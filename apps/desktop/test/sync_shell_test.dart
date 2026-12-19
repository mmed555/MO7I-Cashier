import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:muqtaren_cashier/auth/sanctum_auth.dart';
import 'package:muqtaren_cashier/shell/merchant_shell.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';

void main() {
  testWidgets('shell flushes a pending sale with the session bearer', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1600, 1400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final queue = SyncQueueManager(
      tenantId: 4,
      terminalId: 'DESK-4',
      storage: MemorySyncStorageAdapter(),
    );
    await queue.enqueue(SyncEventType.invoiceCreated, {
      'invoiceNumber': 'OFF-4',
    }, eventId: 'sale-4');

    Map<String, String>? sentHeaders;
    final sync = MerchantSyncController.attach(
      queue: queue,
      apiBaseUrl: 'http://127.0.0.1:8000/api',
      token: 'live-token',
      reachabilityGet: (_) async => 200,
      httpPost: ({required uri, required headers, required body}) async {
        sentHeaders = headers;
        expect(uri.path, '/api/sync/batch');
        return SyncHttpResponse(
          statusCode: 200,
          body: jsonEncode({
            'processed_event_ids': ['sale-4'],
            'failed_event_ids': <Object>[],
            'synced_at': '2026-12-18T00:00:00Z',
          }),
        );
      },
    );
    addTearDown(sync.close);
    await sync.refreshPending();

    await tester.pumpWidget(
      MaterialApp(
        home: MerchantShell(
          session: const SanctumSession(
            token: 'live-token',
            tenantId: 4,
            userName: 'cashier',
            userEmail: 'c@example.com',
          ),
          onLogout: () {},
          syncController: sync,
          autoFlushInterval: Duration.zero,
          initialModuleIndex: 14,
        ),
      ),
    );
    await tester.pump();

    expect(find.text('معلّق: 1'), findsOneWidget);
    await tester.tap(find.byKey(const Key('merchant-sync-flush')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));

    expect(sentHeaders?['Authorization'], 'Bearer live-token');
    expect(sentHeaders?['X-Tenant-ID'], '4');
    expect(find.text('تمت المزامنة'), findsOneWidget);
    expect((await queue.getStats()).pending, 0);
    expect((await queue.getStats()).synced, 1);
  });
}
