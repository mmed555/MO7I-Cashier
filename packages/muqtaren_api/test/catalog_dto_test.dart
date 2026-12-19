import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:test/test.dart';

void main() {
  group('CatalogProduct.fromJson', () {
    test('parses units, barcodes, and nested Laravel list envelopes', () {
      final product = CatalogProduct.fromJson({
        'id': 12,
        'name': 'أرز بسمتي',
        'barcode': '622300000001',
        'sku': 'PRD-0012',
        'category_name': 'بقالة',
        'selling_price': '45.5',
        'stock_quantity': 20,
        'min_stock_level': 5,
        'is_taxable': true,
        'units': [
          {
            'id': 1,
            'name': 'كيس',
            'factor': 1,
            'selling_price': 45.5,
            'barcode': '622300000001',
            'is_default_sale': true,
            'available_stock': 20,
          },
          {
            'id': 2,
            'name': 'كرتونة',
            'factor': 12,
            'selling_price': 500,
            'barcode': '622300000012',
            'is_default_sale': false,
            'available_stock': 1,
          },
        ],
      });

      expect(product.id, 12);
      expect(product.name, 'أرز بسمتي');
      expect(product.sku, 'PRD-0012');
      expect(product.category, 'بقالة');
      expect(product.sellingPrice, 45.5);
      expect(product.stockQuantity, 20);
      expect(product.units, hasLength(2));
      expect(product.defaultSaleUnit.name, 'كيس');
      expect(product.units.last.barcode, '622300000012');
    });

    test('reads expiry, category id, scale flag, and purchase price', () {
      final product = CatalogProduct.fromJson({
        'id': 9,
        'name': 'لبن',
        'barcode': '',
        'category_id': 4,
        'category_name': 'ألبان',
        'selling_price': 12,
        'purchase_price': 8,
        'expiry_date': '2026-12-01',
        'is_scale_item': 1,
        'is_active': false,
        'stock_quantity': 3,
      });

      expect(product.categoryId, 4);
      expect(product.purchasePrice, 8);
      expect(product.expiryDate, '2026-12-01');
      expect(product.isScaleItem, isTrue);
      expect(product.isActive, isFalse);
    });

    test('synthesizes a base unit when units[] is missing', () {
      final product = CatalogProduct.fromJson({
        'id': 3,
        'name': 'ماء',
        'barcode': '111',
        'unit': 'زجاجة',
        'sale_price': 3,
        'stock_quantity': 100,
      });

      expect(product.units, hasLength(1));
      expect(product.defaultSaleUnit.name, 'زجاجة');
      expect(product.defaultSaleUnit.sellingPrice, 3);
      expect(product.defaultSaleUnit.isDefaultSale, isTrue);
    });
  });

  group('CatalogWarehouse.fromJson', () {
    test('parses inventory aggregates from warehouse index', () {
      final warehouse = CatalogWarehouse.fromJson({
        'id': 2,
        'name': 'المخزن الرئيسي',
        'code': 'WH-001',
        'address': 'القاهرة',
        'status': 'active',
        'inventory_count': 14,
        'total_stock': '320.5',
      });

      expect(warehouse.id, 2);
      expect(warehouse.code, 'WH-001');
      expect(warehouse.inventoryCount, 14);
      expect(warehouse.totalStock, 320.5);
      expect(warehouse.isActive, isTrue);
    });
  });

  group('envelope helpers', () {
    test('unwrapObjectList reads products index shape', () {
      final rows = unwrapObjectList({
        'status': 'success',
        'data': {
          'data': [
            {'id': 1, 'name': 'A'},
            {'id': 2, 'name': 'B'},
          ],
          'total': 2,
        },
      });
      expect(rows, hasLength(2));
      expect(rows.first['name'], 'A');
    });

    test('unwrapObject reads product show shape', () {
      final map = unwrapObject({
        'status': 'success',
        'data': {
          'id': 9,
          'name': 'شاي',
          'selling_price': 10,
        },
      });
      expect(map?['id'], 9);
      expect(CatalogProduct.fromJson(map!).name, 'شاي');
    });
  });
}
