import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/mo7i_api.dart';
import 'package:mo7i_mobile/auth/sanctum_auth.dart';
import 'package:mo7i_mobile/employees/employees_page.dart';
import 'package:mo7i_mobile/reports/reports_hub_page.dart';
import 'package:mo7i_mobile/settings/settings_page.dart';
import 'package:mo7i_mobile/theme/muqtaren_theme.dart';
import 'package:mo7i_sync/mo7i_sync.dart';

class _FakeReportsClient implements ReportsApi {
  _FakeReportsClient(this._summary);

  final DashboardSummary _summary;

  @override
  Future<DashboardSummary> dashboardSummary() async => _summary;
}

class _ForbiddenReportsClient implements ReportsApi {
  @override
  Future<DashboardSummary> dashboardSummary() async {
    throw Mo7iApiException(statusCode: 403, message: 'Forbidden');
  }
}

class _FakeEmployeesClient implements EmployeesApi {
  _FakeEmployeesClient(this._employees);

  final List<Employee> _employees;

  @override
  Future<Employee> getById(int id) async {
    return _employees.firstWhere((e) => e.id == id);
  }

  @override
  Future<EmployeesResult> list({String? search, int perPage = 50}) async {
    final q = search?.trim().toLowerCase() ?? '';
    final filtered = q.isEmpty
        ? _employees
        : _employees
            .where((e) => e.name.toLowerCase().contains(q))
            .toList();
    return EmployeesResult(employees: filtered, total: filtered.length);
  }
}

void main() {
  const session = SanctumSession(
    token: 't',
    tenantId: 1,
    userName: 'cashier',
    userEmail: 'c@example.com',
  );

  testWidgets('reports hub renders live dashboard summary', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: ReportsHubPage(
              session: session,
              client: _FakeReportsClient(
                const DashboardSummary(
                  todaySalesTotal: 250,
                  todayInvoicesCount: 3,
                  treasuryBalance: 1000,
                  lowStockCount: 1,
                  recentInvoices: [
                    DashboardRecentInvoice(
                      id: 1,
                      invoiceNumber: 'INV-R1',
                      totalAmount: 80,
                      cashierName: 'أحمد',
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('التقارير'), findsOneWidget);
    expect(find.text('مبيعات اليوم'), findsOneWidget);
    expect(find.textContaining('250.00'), findsOneWidget);
    expect(find.text('مجموعات التقارير'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('INV-R1'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('INV-R1'), findsOneWidget);
  });

  testWidgets('reports hub shows forbidden state', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: ReportsHubPage(
              session: session,
              client: _ForbiddenReportsClient(),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('غير مصرح'), findsOneWidget);
  });

  testWidgets('employees list renders and opens detail stub', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: EmployeesPage(
              session: session,
              client: _FakeEmployeesClient([
                const Employee(
                  id: 2,
                  name: 'سارة',
                  status: 'active',
                  code: 'EMP-0002',
                  jobTitle: 'كاشير',
                  roleName: 'كاشير',
                ),
              ]),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('الموظفين'), findsOneWidget);
    expect(find.text('سارة'), findsOneWidget);

    await tester.tap(find.text('سارة'));
    await tester.pumpAndSettle();
    expect(find.text('تفاصيل الموظف'), findsNothing);
    expect(find.textContaining('عرض أساسي'), findsOneWidget);
  });

  testWidgets('settings shows API base and pending sync count', (tester) async {
    final queue = SyncQueueManager(tenantId: 1, terminalId: 'TEST');
    await queue.enqueue(SyncEventType.invoiceCreated, {'total': 10});

    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: SettingsPage(
              session: session,
              syncQueue: queue,
              apiBaseUrl: 'http://example.test/api',
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('الإعدادات'), findsOneWidget);
    expect(find.text('http://example.test/api'), findsOneWidget);
    expect(find.text('أحداث بانتظار المزامنة'), findsOneWidget);
    expect(find.text('1'), findsWidgets);
  });
}
