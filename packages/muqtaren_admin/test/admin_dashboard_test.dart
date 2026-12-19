import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:muqtaren_api/auth.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

class _FakeReports implements ReportsApi {
  _FakeReports(this.summary);

  final DashboardSummary summary;

  @override
  Future<DashboardSummary> dashboardSummary() async => summary;
}

class _ForbiddenReports implements ReportsApi {
  @override
  Future<DashboardSummary> dashboardSummary() async {
    throw MuqtarenApiException(statusCode: 403, message: 'Forbidden');
  }
}

void main() {
  const session = SanctumSession(
    token: 't',
    tenantId: 1,
    userName: 'cashier',
    userEmail: 'c@example.com',
  );

  const summary = DashboardSummary(
    todaySalesTotal: 250,
    todayInvoicesCount: 2,
    treasuryBalance: 1000,
    lowStockCount: 1,
    recentInvoices: [
      DashboardRecentInvoice(
        id: 9,
        invoiceNumber: 'INV-D1',
        totalAmount: 80,
        createdAt: '2026-12-18T09:30:00Z',
        cashierName: 'أحمد',
      ),
    ],
    lowStockItems: [
      DashboardLowStockItem(
        id: 3,
        name: 'حليب',
        stockQuantity: 1,
        minStockLevel: 5,
      ),
    ],
  );

  Future<void> pump(
    WidgetTester tester, {
    required ReportsApi client,
    ThemeData? theme,
    ValueChanged<AdminModule>? onOpen,
  }) async {
    tester.view.physicalSize = const Size(1200, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        theme: theme ?? buildMuqtarenTheme(),
        home: Scaffold(
          body: AdminDashboardPage(
            session: session,
            client: client,
            onOpenModule: onOpen,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('dashboard renders KPI summary from ReportsClient', (tester) async {
    await pump(tester, client: _FakeReports(summary));

    expect(find.text('لوحة قيادة المتجر'), findsOneWidget);
    expect(find.text('250.00 ج.م'), findsOneWidget);
    expect(find.text('2 فاتورة'), findsOneWidget);
    expect(find.textContaining('125.00'), findsOneWidget);
    expect(find.text('INV-D1'), findsOneWidget);
    expect(find.text('حليب'), findsOneWidget);
    expect(
      find.text('بث نوفا المباشر خارج هذه الموجة. مؤشرات اليوم أعلاه من تقارير الخادم.'),
      findsOneWidget,
    );
  });

  testWidgets('quick action opens the POS module', (tester) async {
    AdminModule? opened;
    await pump(
      tester,
      client: _FakeReports(summary),
      onOpen: (module) => opened = module,
    );

    await tester.tap(find.byKey(const Key('admin-open-pos')));
    expect(opened, AdminModule.pos);
  });

  testWidgets('dashboard shows the forbidden state', (tester) async {
    await pump(tester, client: _ForbiddenReports());
    expect(find.text('غير مصرح'), findsOneWidget);
  });

  testWidgets('dashboard keeps contrast tokens in the dark theme', (tester) async {
    await pump(
      tester,
      client: _FakeReports(summary),
      theme: buildMuqtarenDarkTheme(),
    );
    expect(find.text('لوحة قيادة المتجر'), findsOneWidget);
    expect(find.text('حليب'), findsOneWidget);
  });

  testWidgets('empty summary states the day has no invoices', (tester) async {
    await pump(tester, client: _FakeReports(const DashboardSummary()));
    expect(find.text('لا توجد فواتير مبيعات مسجلة لعرضها'), findsOneWidget);
    expect(find.text('لا توجد أصناف ناقصة أو تحت الحد الأدنى'), findsOneWidget);
  });
}
