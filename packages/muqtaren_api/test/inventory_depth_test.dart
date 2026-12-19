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

void main() {
  group('inventory DTOs', () {
    test('parses a transfer, audit, waste row, and low-stock alert', () {
      final transfer = StockTransfer.fromJson({
        'id': 3,
        'transfer_number': 'TRF-20261218-0001',
        'status': 'pending',
        'from_warehouse': {'id': 1, 'name': 'الرئيسي'},
        'to_warehouse': {'id': 2, 'name': 'الفرع'},
        'items': [
          {
            'id': 9,
            'product_id': 4,
            'quantity': '2.5',
            'product': {'id': 4, 'name': 'أرز'},
          },
        ],
      });
      expect(transfer.number, 'TRF-20261218-0001');
      expect(transfer.fromName, 'الرئيسي');
      expect(transfer.items.single.productName, 'أرز');
      expect(transfer.items.single.quantity, 2.5);

      final audit = StockAuditRecord.fromJson({
        'id': 8,
        'audit_number': 'AUD-20261218-0001',
        'status': 'in_progress',
        'type': 'blind',
        'warehouse': {'id': 1, 'name': 'الرئيسي'},
        'counted_items': 1,
        'total_variance': -1,
        'items': [
          {
            'product_id': 4,
            'system_quantity': 10,
            'counted_quantity': 9,
            'variance': -1,
            'product': {'name': 'أرز'},
          },
        ],
      });
      expect(audit.type, 'blind');
      expect(audit.items.single.variance, -1);

      final waste = WasteRecord.fromJson({
        'id': 2,
        'tracking_number': 'DMG-1',
        'quantity': 1,
        'total_cost': 15,
        'reason': 'expired',
        'disposal_status': 'pending',
        'product': {'id': 4, 'name': 'لبن'},
        'warehouse': {'id': 1, 'name': 'الرئيسي'},
      });
      expect(waste.reason, 'expired');
      expect(waste.productName, 'لبن');

      final alert = LowStockAlert.fromJson({
        'current_stock': 1,
        'min_stock_level': 5,
        'shortage_quantity': 4,
        'reorder_urgency': 'high',
        'product': {'name': 'حليب'},
        'warehouse': {'name': 'الرئيسي'},
      });
      expect(alert.urgency, 'high');
      expect(alert.shortageQuantity, 4);
    });

    test('draft omits blank text and sends prices under Laravel keys', () {
      final json = const ProductDraft(
        name: '  شاي ',
        barcode: '',
        setBarcode: true,
        sellingPrice: 10,
        expiryDate: '',
        setExpiry: true,
        isScaleItem: true,
      ).toJson();
      expect(json['name'], 'شاي');
      expect(json['barcode'], isNull);
      expect(json['selling_price'], 10);
      expect(json['sale_price'], 10);
      expect(json['expiry_date'], isNull);
      expect(json['is_scale_item'], isTrue);
      expect(json.containsKey('sku'), isFalse);
    });
  });

  group('inventory clients', () {
    test('create product and read paginated movements', () async {
      final mock = MockClient((request) async {
        expect(request.headers['Authorization'], 'Bearer tok');
        expect(request.headers['X-Tenant-ID'], '7');
        if (request.method == 'POST' && request.url.path.endsWith('/products')) {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['name'], 'شاي');
          expect(body['category_id'], 4);
          return jsonResponse({
            'status': 'success',
            'data': {
              'id': 15,
              'name': 'شاي',
              'barcode': '555',
              'selling_price': 6,
              'category_id': 4,
            },
          }, 201);
        }
        expect(request.url.path, endsWith('/products/15/movements'));
        return jsonResponse({
          'status': 'success',
          'product': {'id': 15, 'name': 'شاي'},
          'data': {
            'data': [
              {
                'id': 1,
                'type': 'in',
                'quantity': 4,
                'balance_after': 4,
                'warehouse': {'name': 'الرئيسي'},
                'reference_type': 'opening_stock',
              },
            ],
          },
        }, 200);
      });
      final admin = ProductAdminClient(
        http: MuqtarenHttpClient(
          baseUrl: 'http://example.test/api',
          token: 'tok',
          tenantId: 7,
          httpClient: mock,
        ),
      );
      final created = await admin.createProduct(
        const ProductDraft(name: 'شاي', categoryId: 4, sellingPrice: 6),
      );
      expect(created.id, 15);
      final moves = await admin.movements(15);
      expect(moves.single.type, 'in');
      expect(moves.single.warehouseName, 'الرئيسي');
    });

    test('posts a transfer and reads low-stock summary plus waste stats', () async {
      final mock = MockClient((request) async {
        if (request.method == 'POST') {
          expect(request.url.path, endsWith('/inventory/transfers'));
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['from_warehouse_id'], 1);
          expect(body['to_warehouse_id'], 2);
          final items = body['items'] as List;
          expect(items.single['quantity'], 3);
          return jsonResponse({
            'status': 'success',
            'data': {
              'id': 9,
              'transfer_number': 'TRF-9',
              'status': 'pending',
              'from_warehouse': {'id': 1, 'name': 'أ'},
              'to_warehouse': {'id': 2, 'name': 'ب'},
              'items': [
                {'id': 1, 'product_id': 4, 'quantity': 3, 'product': {'name': 'أرز'}},
              ],
            },
          }, 201);
        }
        if (request.url.path.endsWith('/alerts/low-stock')) {
          return jsonResponse({
            'status': 'success',
            'data': [
              {
                'current_stock': 0,
                'min_stock_level': 2,
                'shortage_quantity': 2,
                'reorder_urgency': 'critical',
                'product': {'name': 'حليب'},
                'warehouse': {'name': 'الرئيسي'},
              },
            ],
            'summary': {'total_alerts': 1, 'critical_count': 1},
          }, 200);
        }
        return jsonResponse({
          'status': 'success',
          'data': {
            'total_records': 2,
            'total_financial_loss': 40.5,
            'total_units_lost': 3,
          },
        }, 200);
      });
      final inventory = InventoryClient(
        http: MuqtarenHttpClient(
          baseUrl: 'http://example.test/api',
          token: 'tok',
          tenantId: 7,
          httpClient: mock,
        ),
      );
      final transfer = await inventory.createTransfer(
        fromWarehouseId: 1,
        toWarehouseId: 2,
        productId: 4,
        quantity: 3,
      );
      expect(transfer.number, 'TRF-9');
      final low = await inventory.lowStock();
      expect(low.criticalCount, 1);
      expect(low.alerts.single.productName, 'حليب');
      final stats = await inventory.wasteStats();
      expect(stats.totalLoss, 40.5);
      expect(stats.totalRecords, 2);
    });

    test('surfaces the first Laravel validation error', () async {
      final mock = MockClient((request) async {
        return jsonResponse({
          'message': 'The given data was invalid.',
          'errors': {
            'name': ['اسم الصنف مطلوب'],
          },
        }, 422);
      });
      final admin = ProductAdminClient(
        http: MuqtarenHttpClient(
          baseUrl: 'http://example.test/api',
          token: 'tok',
          tenantId: 7,
          httpClient: mock,
        ),
      );
      expect(
        () => admin.createProduct(const ProductDraft(name: 'x')),
        throwsA(
          isA<MuqtarenApiException>().having((error) => error.message, 'message', 'اسم الصنف مطلوب'),
        ),
      );
    });
  });
}
