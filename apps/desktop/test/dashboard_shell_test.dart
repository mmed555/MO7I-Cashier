import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mo7i_admin/mo7i_admin.dart';
import 'package:mo7i_api/mo7i_api.dart';
import 'package:mo7i_desktop/auth/sanctum_auth.dart';
import 'package:mo7i_desktop/shell/merchant_shell.dart';
import 'package:mo7i_sync/mo7i_sync.dart';

class _FakeReports implements ReportsApi {
  @override
  Future<DashboardSummary> dashboardSummary() async {
    return const DashboardSummary(
      todaySalesTotal: 10,
      todayInvoicesCount: 2,
      treasuryBalance: 40,
    );
  }
}

void main() {
  testWidgets('POS mode lands on the admin dashboard', (tester) async {
    tester.view.physicalSize = const Size(1400, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final queue = SyncQueueManager(
      tenantId: 1,
      terminalId: 'DESK-1',
      storage: MemorySyncStorageAdapter(),
    );
    final sync = MerchantSyncController.attach(
      queue: queue,
      apiBaseUrl: 'http://127.0.0.1:8000/api',
      token: 'live-token',
      reachabilityGet: (_) async => 200,
      httpPost: ({required uri, required headers, required body}) async {
        return SyncHttpResponse(
          statusCode: 200,
          body: jsonEncode({
            'processed_event_ids': <Object>[],
            'failed_event_ids': <Object>[],
            'synced_at': '2026-12-18T00:00:00Z',
          }),
        );
      },
    );
    addTearDown(sync.close);

    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: MerchantShell(
          session: const SanctumSession(
            token: 'live-token',
            tenantId: 1,
            userName: 'cashier',
            userEmail: 'c@example.com',
          ),
          onLogout: () {},
          syncController: sync,
          autoFlushInterval: Duration.zero,
          reportsClient: _FakeReports(),
        ),
      ),
    );
    await tester.pump();
    await tester.pump();

    expect(find.text('لوحة القيادة'), findsWidgets);
    expect(find.text('لوحة قيادة المتجر'), findsOneWidget);
    expect(find.text('10.00 ج.م'), findsOneWidget);
  });
}
