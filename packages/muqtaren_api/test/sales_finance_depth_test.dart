import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:test/test.dart';

http.Response jsonResponse(Object body, int status) {
  return http.Response.bytes(
    utf8.encode(jsonEncode(body)),
    status,
    headers: const {'content-type': 'application/json; charset=utf-8'},
  );
}

MuqtarenHttpClient clientFor(MockClient mock) {
  return MuqtarenHttpClient(
    baseUrl: 'http://127.0.0.1:8000/api',
    token: 'tok',
    tenantId: 7,
    httpClient: mock,
  );
}

void main() {
  test('parses sales return, hold, shift, and price check', () {
    final ret = SalesReturnRecord.fromJson({
      'id': 4,
      'return_no': 'RET-1',
      'original_invoice_no': 'INV-9',
      'client_name': 'سارة',
      'refund_method': 'cash',
      'net_refund': '12.5',
    });
    expect(ret.returnNo, 'RET-1');
    expect(ret.netRefund, 12.5);

    final held = HeldInvoice.fromJson({
      'id': 2,
      'hold_ref_number': 'HOLD-A',
      'client_name': 'علي',
      'total_amount': 30,
      'items_count': 1,
    });
    expect(held.holdRef, 'HOLD-A');

    final shift = CashierShiftSnapshot.fromJson({
      'shift': {
        'id': 8,
        'shift_number': 'SHIFT-8',
        'cashier_name': 'كاشير',
        'status': 'active',
        'opening_balance': 100,
      },
      'summary': {'invoices_count': 3, 'total_sales': 90, 'current_drawer_cash': 80},
    });
    expect(shift.isOpen, isTrue);
    expect(shift.summary.totalSales, 90);

    final price = PriceCheckResult.fromJson({
      'id': 5,
      'name': 'شاي',
      'barcode': '555',
      'sale_price': 6,
      'stock_quantity': 4,
      'unit': 'علبة',
    });
    expect(price.price, 6);
    expect(price.unit, 'علبة');
  });

  test('sales ops posts a return, a hold, an admin invoice, and reads price', () async {
    final mock = MockClient((request) async {
      expect(request.headers['Authorization'], 'Bearer tok');
      expect(request.headers['X-Tenant-ID'], '7');
      if (request.url.path.endsWith('/sales/returns') && request.method == 'POST') {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['original_invoice_id'], 9);
        expect(body['items'], isA<List>());
        return jsonResponse({
          'status': 'success',
          'data': {'id': 1, 'return_no': 'RET-9', 'net_refund': 10},
        }, 201);
      }
      if (request.url.path.endsWith('/sales/suspended') && request.method == 'POST') {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['total_amount'], 20);
        return jsonResponse({
          'status': 'success',
          'data': {'id': 3, 'hold_ref_number': 'HOLD-3', 'total_amount': 20},
        }, 200);
      }
      if (request.url.path.endsWith('/sales/invoices') && request.method == 'POST') {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['invoice_type'], 'admin');
        expect(body['source'], 'admin');
        expect(body['payment_method'], 'cash');
        return jsonResponse({
          'status': 'success',
          'data': {
            'id': 11,
            'invoice_no': 'INV-11',
            'status': 'completed',
            'payment_method': 'cash',
            'total_net': 20,
            'items': [],
          },
        }, 201);
      }
      if (request.url.path.contains('/sales/price-check/')) {
        return jsonResponse({
          'status': 'success',
          'data': {'id': 5, 'name': 'شاي', 'sale_price': 6, 'barcode': '555'},
        }, 200);
      }
      return jsonResponse({'message': 'unexpected ${request.method} ${request.url}'}, 500);
    });
    final api = SalesOpsClient(http: clientFor(mock));
    final createdReturn = await api.storeReturn(
      const SalesReturnDraft(
        originalInvoiceId: 9,
        items: [SalesLineDraft(productId: 4, quantity: 1, unitPrice: 10)],
      ),
    );
    expect(createdReturn.returnNo, 'RET-9');
    final held = await api.holdInvoice(
      items: const [SalesLineDraft(productId: 4, quantity: 2, unitPrice: 10)],
      totalAmount: 20,
    );
    expect(held.holdRef, 'HOLD-3');
    final invoice = await api.createInvoice(
      const AdminInvoiceDraft(
        paymentMethod: 'cash',
        items: [SalesLineDraft(productId: 4, quantity: 2, unitPrice: 10)],
      ),
    );
    expect(invoice.invoiceNo, 'INV-11');
    final price = await api.priceCheck('555');
    expect(price.name, 'شاي');
  });

  test('delivery assign and settlement, purchase invoice, expense, journal, kds bump', () async {
    final mock = MockClient((request) async {
      if (request.url.path.endsWith('/delivery/orders/4/assign')) {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['delivery_agent_id'], 2);
        return jsonResponse({
          'success': true,
          'data': {
            'id': 4,
            'delivery_order_number': 'DEL-4',
            'status': 'dispatched',
            'agent': {'name': 'كريم'},
          },
        }, 200);
      }
      if (request.url.path.endsWith('/delivery/settlements') && request.method == 'POST') {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['amount'], 50);
        expect(body['safe_id'], 1);
        return jsonResponse({
          'success': true,
          'data': {'id': 8, 'settlement_number': 'STL-8', 'amount': 50},
        }, 201);
      }
      if (request.url.path.endsWith('/purchases/invoices') && request.method == 'POST') {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['supplier_id'], 3);
        expect(body['items'], isA<List>());
        return jsonResponse({
          'status': 'success',
          'data': {'id': 6, 'invoice_number': 'PINV-6', 'total_amount': 40},
        }, 201);
      }
      if (request.url.path.endsWith('/treasury/expenses') && request.method == 'POST') {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['recipient_name'], 'مورد كهرباء');
        expect(body['net_amount'], 15);
        return jsonResponse({
          'success': true,
          'data': {
            'id': 1,
            'expense_number': 'EXP-1',
            'total_amount': 15,
            'recipient_name': 'مورد كهرباء',
          },
        }, 201);
      }
      if (request.url.path.endsWith('/treasury/shifts/close-reconciliation')) {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['denominations'], [
          {'value': 200, 'count': 1},
        ]);
        return jsonResponse({
          'success': true,
          'data': {
            'expected_cash': 200,
            'actual_cash': 200,
            'variance': 0,
            'status': 'متزن',
          },
        }, 200);
      }
      if (request.url.path.endsWith('/accounting/journal-entries') && request.method == 'POST') {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        final lines = body['lines'] as List;
        expect(lines.length, 2);
        return jsonResponse({
          'success': true,
          'data': {
            'id': 9,
            'entry_number': 'JE-9',
            'entry_date': '2026-12-18',
            'notes': 'قيد افتتاح',
            'lines': [
              {'debit': 10, 'credit': 0},
              {'debit': 0, 'credit': 10},
            ],
          },
        }, 201);
      }
      if (request.url.path.endsWith('/kds/orders/3/bump')) {
        return jsonResponse({
          'success': true,
          'data': {'id': 3, 'order_number': 'KDS-3', 'status': 'preparing', 'items': []},
        }, 200);
      }
      if (request.url.path.endsWith('/digital-services/transactions/execute')) {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['customer_identifier'], '0100');
        return jsonResponse({
          'success': true,
          'data': {'id': 1, 'amount': 20, 'customer_identifier': '0100', 'status': 'success'},
        }, 200);
      }
      if (request.url.path.endsWith('/accounting/chart-of-accounts')) {
        return jsonResponse({
          'success': true,
          'data': {
            'accounts': [
              {'id': 1, 'code': '1210', 'name_ar': 'المخزون', 'type': 'asset', 'current_balance': 40},
            ],
            'stats': {'total_assets': 40, 'total_liabilities': 0},
          },
        }, 200);
      }
      return jsonResponse({'message': 'unexpected ${request.method} ${request.url}'}, 500);
    });
    final httpClient = clientFor(mock);
    final delivery = DeliveryClient(http: httpClient);
    final order = await delivery.assignOrder(4, 2);
    expect(order.status, 'dispatched');
    expect(order.agentName, 'كريم');
    final settlement = await delivery.settleCash(agentId: 2, safeId: 1, amount: 50);
    expect(settlement.number, 'STL-8');

    final purchases = PurchasesClient(http: httpClient);
    final invoice = await purchases.storeInvoice(
      supplierId: 3,
      warehouseId: 1,
      invoiceDate: '2026-12-18',
      items: const [PurchaseLineDraft(productId: 4, quantity: 2, unitPrice: 20)],
    );
    expect(invoice.number, 'PINV-6');
    expect(invoice.total, 40);

    final treasury = TreasuryDepthClient(http: httpClient);
    final expense = await treasury.storeExpense(
      safeId: 1,
      categoryId: 2,
      netAmount: 15,
      recipientName: 'مورد كهرباء',
    );
    expect(expense.number, 'EXP-1');
    final closed = await treasury.closeShift(
      shiftId: 8,
      safeId: 1,
      denominations: const [CashDenomination(value: 200, count: 1)],
    );
    expect(closed.statusLabel, 'متزن');
    expect(closed.variance, 0);

    final accounting = AccountingClient(http: httpClient);
    final entry = await accounting.storeJournal(
      entryDate: '2026-12-18',
      notes: 'قيد افتتاح',
      lines: const [
        JournalLineDraft(accountId: 1, debit: 10, credit: 0),
        JournalLineDraft(accountId: 2, debit: 0, credit: 10),
      ],
    );
    expect(entry.number, 'JE-9');
    expect(entry.totalDebit, 10);
    final chart = await accounting.chart();
    expect(chart.accounts.single.code, '1210');
    expect(chart.assets, 40);

    final kds = KdsClient(http: httpClient);
    final bumped = await kds.bump(3);
    expect(bumped.status, 'preparing');

    final digital = DigitalServicesClient(http: httpClient);
    final tx = await digital.execute(serviceId: 1, customerIdentifier: '0100', amount: 20);
    expect(tx.amount, 20);
  });
}
