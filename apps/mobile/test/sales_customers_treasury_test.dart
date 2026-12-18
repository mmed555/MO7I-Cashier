import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/mo7i_api.dart';
import 'package:mo7i_mobile/auth/sanctum_auth.dart';
import 'package:mo7i_mobile/customers/customers_page.dart';
import 'package:mo7i_mobile/sales/sales_invoices_page.dart';
import 'package:mo7i_mobile/theme/muqtaren_theme.dart';
import 'package:mo7i_mobile/treasury/treasury_page.dart';

class _FakeSalesClient implements SalesInvoicesApi {
  _FakeSalesClient(this._invoices);

  final List<SalesInvoice> _invoices;

  @override
  Future<SalesInvoice> getById(int id) async {
    return _invoices.firstWhere((i) => i.id == id);
  }

  @override
  Future<SalesInvoicesResult> list({String? search, int perPage = 50}) async {
    final q = search?.trim().toLowerCase() ?? '';
    final filtered = q.isEmpty
        ? _invoices
        : _invoices
            .where((i) => i.invoiceNo.toLowerCase().contains(q))
            .toList();
    return SalesInvoicesResult(invoices: filtered, total: filtered.length);
  }
}

class _FakeCustomersClient implements CustomersApi {
  _FakeCustomersClient(this._customers);

  final List<Customer> _customers;

  @override
  Future<Customer> getById(int id) async {
    return _customers.firstWhere((c) => c.id == id);
  }

  @override
  Future<CustomersResult> list({String? search, int perPage = 50}) async {
    return CustomersResult(
      customers: _customers,
      total: _customers.length,
      kpis: const CustomerKpis(totalCustomers: 1),
    );
  }
}

class _FakeTreasuryClient implements TreasuryApi {
  @override
  Future<TreasuryDashboard> dashboard() async {
    return const TreasuryDashboard(
      summary: TreasurySummary(totalLiquidity: 1000, cashInVaults: 1000),
      safes: [
        TreasurySafe(
          id: 1,
          code: 'SAFE-1',
          nameAr: 'الخزنة الرئيسية',
          type: 'main_safe',
          currentBalance: 1000,
        ),
      ],
    );
  }

  @override
  Future<TreasurySafesResult> listSafes() async {
    return const TreasurySafesResult(
      safes: [
        TreasurySafe(
          id: 1,
          code: 'SAFE-1',
          nameAr: 'الخزنة الرئيسية',
          type: 'main_safe',
          currentBalance: 1000,
        ),
      ],
      total: 1,
    );
  }
}

void main() {
  const session = SanctumSession(
    token: 't',
    tenantId: 1,
    userName: 'cashier',
    userEmail: 'c@example.com',
  );

  testWidgets('sales list renders invoices from client', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: SalesInvoicesPage(
              session: session,
              client: _FakeSalesClient([
                const SalesInvoice(
                  id: 1,
                  invoiceNo: 'INV-100',
                  status: 'completed',
                  paymentMethod: 'cash',
                  totalNet: 55,
                  clientName: 'عميل نقدي',
                  items: [],
                ),
              ]),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('المبيعات'), findsOneWidget);
    expect(find.text('INV-100'), findsOneWidget);
  });

  testWidgets('customers list renders rows from client', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: CustomersPage(
              session: session,
              client: _FakeCustomersClient([
                const Customer(
                  id: 1,
                  name: 'محمود',
                  phone1: '0100',
                  currentBalance: 20,
                  code: 'C-1',
                ),
              ]),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('العملاء'), findsOneWidget);
    expect(find.text('محمود'), findsOneWidget);
  });

  testWidgets('treasury overview renders summary and safes', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: TreasuryPage(
              session: session,
              client: _FakeTreasuryClient(),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('الخزينة'), findsOneWidget);
    expect(find.text('الخزنة الرئيسية'), findsOneWidget);
    expect(find.textContaining('1000.00'), findsWidgets);
  });
}
