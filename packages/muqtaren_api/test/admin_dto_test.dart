import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:test/test.dart';

void main() {
  group('SalesInvoice.fromJson', () {
    test('parses invoice, cashier nested name, and line items', () {
      final invoice = SalesInvoice.fromJson({
        'id': 41,
        'invoice_no': 'INV-20260418-A1',
        'status': 'completed',
        'payment_method': 'cash',
        'invoice_type': 'pos_quick',
        'client_name': 'عميل نقدي',
        'client_phone': '01000000000',
        'subtotal': '100',
        'discount_amount': 5,
        'tax_amount': 14,
        'total_net': '109',
        'paid_amount': 109,
        'remaining_amount': 0,
        'created_at': '2026-04-18T10:00:00.000000Z',
        'cashier': {'id': 2, 'name': 'أحمد'},
        'items': [
          {
            'id': 1,
            'product_id': 9,
            'product_name': 'شاي',
            'unit_name': 'علبة',
            'quantity': 2,
            'unit_price': 50,
            'total_price': 100,
          },
        ],
      });

      expect(invoice.id, 41);
      expect(invoice.invoiceNo, 'INV-20260418-A1');
      expect(invoice.cashierName, 'أحمد');
      expect(invoice.totalNet, 109);
      expect(invoice.items, hasLength(1));
      expect(invoice.items.first.productName, 'شاي');
      expect(invoice.items.first.quantity, 2);
      expect(invoice.isVoided, isFalse);
    });

    test('falls back total_amount when total_net missing', () {
      final invoice = SalesInvoice.fromJson({
        'id': 1,
        'invoice_no': 'INV-1',
        'status': 'voided',
        'payment_method': 'card',
        'total_amount': 55.5,
        'items': [],
      });
      expect(invoice.totalNet, 55.5);
      expect(invoice.isVoided, isTrue);
    });
  });

  group('Customer.fromJson', () {
    test('parses phones, balance, and credit status', () {
      final customer = Customer.fromJson({
        'id': 7,
        'code': 'C-0007',
        'name': 'محمود',
        'phone_1': '01111111111',
        'phone_2': '01222222222',
        'current_balance': '250.75',
        'credit_limit': 1000,
        'credit_status': 'active',
        'is_active': true,
      });

      expect(customer.id, 7);
      expect(customer.code, 'C-0007');
      expect(customer.primaryPhone, '01111111111');
      expect(customer.currentBalance, 250.75);
      expect(customer.creditStatus, 'active');
    });
  });

  group('CustomerKpis.fromJson', () {
    test('parses index KPI strip', () {
      final kpis = CustomerKpis.fromJson({
        'total_customers': 12,
        'total_debit': '500',
        'total_credit': 20,
        'due_today_count': 2,
        'overdue_count': 1,
      });
      expect(kpis.totalCustomers, 12);
      expect(kpis.totalDebit, 500);
      expect(kpis.overdueCount, 1);
    });
  });

  group('TreasurySafe + TreasurySummary', () {
    test('parses safe with appended name and custodian', () {
      final safe = TreasurySafe.fromJson({
        'id': 3,
        'code': 'SAFE-MAIN',
        'name_ar': 'الخزنة الرئيسية',
        'name': 'الخزنة الرئيسية',
        'type': 'main_safe',
        'status': 'active',
        'current_balance': '1500.00',
        'currency_code': 'EGP',
        'custodian': {'id': 1, 'name': 'مدير'},
        'transactions_count': 8,
      });

      expect(safe.id, 3);
      expect(safe.displayName, 'الخزنة الرئيسية');
      expect(safe.currentBalance, 1500);
      expect(safe.custodianName, 'مدير');
      expect(safe.isActive, isTrue);
    });

    test('parses dashboard summary', () {
      final summary = TreasurySummary.fromJson({
        'cash_in_drawers': 100,
        'cash_in_vaults': 200,
        'bank_balances': 300,
        'wallet_balances': 50,
        'petty_cash': 25,
        'total_liquidity': 675,
        'today_expenses': 40,
        'pending_transfers_count': 2,
      });
      expect(summary.totalLiquidity, 675);
      expect(summary.pendingTransfersCount, 2);
    });
  });

  group('Employee.fromJson', () {
    test('parses role nest, job title, and status', () {
      final employee = Employee.fromJson({
        'id': 4,
        'code': 'EMP-0004',
        'name': 'نور',
        'phone': '01012345678',
        'job_title': 'كاشير',
        'department': 'المبيعات',
        'status': 'active',
        'base_salary': '3500.00',
        'hire_date': '2025-01-10',
        'role': {'id': 2, 'name_ar': 'كاشير', 'name': 'Cashier'},
      });

      expect(employee.id, 4);
      expect(employee.code, 'EMP-0004');
      expect(employee.jobTitle, 'كاشير');
      expect(employee.roleName, 'كاشير');
      expect(employee.baseSalary, 3500);
      expect(employee.isActive, isTrue);
    });
  });

  group('DashboardSummary.fromJson', () {
    test('parses KPI strip and recent invoices', () {
      final summary = DashboardSummary.fromJson({
        'today_sales_total': '1250.5',
        'today_invoices_count': 8,
        'treasury_balance': 900,
        'low_stock_count': 2,
        'recent_invoices': [
          {
            'id': 11,
            'invoice_number': 'INV-11',
            'total_amount': 40,
            'cashier_name': 'أحمد',
          },
        ],
        'low_stock_items': [
          {
            'id': 3,
            'name': 'شاي',
            'stock_quantity': 1,
            'min_stock_level': 5,
          },
        ],
      });

      expect(summary.todaySalesTotal, 1250.5);
      expect(summary.todayInvoicesCount, 8);
      expect(summary.lowStockCount, 2);
      expect(summary.recentInvoices, hasLength(1));
      expect(summary.recentInvoices.first.invoiceNumber, 'INV-11');
      expect(summary.lowStockItems.first.name, 'شاي');
    });
  });

  group('admin envelopes', () {
    test('unwrapObjectList reads paginated sales index', () {
      final rows = unwrapObjectList({
        'status': 'success',
        'data': {
          'data': [
            {'id': 1, 'invoice_no': 'A'},
            {'id': 2, 'invoice_no': 'B'},
          ],
          'total': 2,
        },
      });
      expect(rows, hasLength(2));
      expect(SalesInvoice.fromJson(rows.first).invoiceNo, 'A');
    });

    test('unwrapObject reads customer show shape', () {
      final map = unwrapObject({
        'status': 'success',
        'data': {
          'id': 9,
          'name': 'سارة',
          'phone_1': '015',
          'current_balance': 0,
        },
      });
      expect(map?['id'], 9);
      expect(Customer.fromJson(map!).name, 'سارة');
    });

    test('unwrapObject reads dashboard-summary envelope', () {
      final map = unwrapObject({
        'status': 'success',
        'data': {
          'today_sales_total': 10,
          'today_invoices_count': 1,
          'treasury_balance': 0,
          'low_stock_count': 0,
          'recent_invoices': [],
          'low_stock_items': [],
        },
      });
      expect(DashboardSummary.fromJson(map!).todaySalesTotal, 10);
    });
  });

  group('SalesInvoice storefront detection', () {
    test('marks Website source and WEB- invoice numbers as storefront', () {
      final web = SalesInvoice.fromJson({
        'id': 9,
        'invoice_no': 'WEB-20260418-A1',
        'status': 'completed',
        'payment_method': 'cash',
        'source': 'Website',
        'invoice_type': 'delivery',
        'total_net': 40,
        'items': [],
      });
      expect(web.isStorefrontOrder, isTrue);
      expect(web.source, 'Website');

      final pos = SalesInvoice.fromJson({
        'id': 10,
        'invoice_no': 'INV-1',
        'status': 'completed',
        'payment_method': 'cash',
        'source': 'POS',
        'invoice_type': 'pos_quick',
        'total_net': 20,
        'items': [],
      });
      expect(pos.isStorefrontOrder, isFalse);
    });
  });

  group('Promotion.fromJson', () {
    test('parses promotion fields and rules payload', () {
      final promo = Promotion.fromJson({
        'id': 3,
        'name': 'خصم رمضان',
        'type': 'percentage',
        'is_active': true,
        'description': 'خصم 10%',
        'min_purchase_amount': '100',
        'priority': 5,
        'rules_payload': {'discount_percentage': 10},
        'start_date': '2026-03-01T00:00:00.000000Z',
      });
      expect(promo.id, 3);
      expect(promo.name, 'خصم رمضان');
      expect(promo.type, 'percentage');
      expect(promo.isActive, isTrue);
      expect(promo.minPurchaseAmount, 100);
      expect(promo.rulesPayload['discount_percentage'], 10);
    });

    test('unwrapObjectList reads paginated promotions envelope', () {
      final rows = unwrapObjectList({
        'success': true,
        'data': {
          'data': [
            {
              'id': 1,
              'name': 'عرض',
              'type': 'fixed_amount',
              'is_active': false,
            },
          ],
          'total': 1,
        },
      });
      expect(rows, hasLength(1));
      expect(Promotion.fromJson(rows.first).isActive, isFalse);
    });
  });
}
