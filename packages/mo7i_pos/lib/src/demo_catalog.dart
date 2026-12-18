import 'product.dart';

/// Offline demo products so POS stays usable when Laravel is unreachable.
List<PosProduct> demoCatalogProducts() {
  return [
    PosProduct(
      id: 9001,
      name: 'مياه معدنية 600مل',
      barcode: '6223000000001',
      sku: 'DEMO-WATER',
      category: 'مشروبات',
      sellingPrice: 5,
      stockQuantity: 120,
      units: const [
        ProductUnit(
          id: 1,
          name: 'قطعة',
          factor: 1,
          sellingPrice: 5,
          barcode: '6223000000001',
          isDefaultSale: true,
          availableStock: 120,
        ),
        ProductUnit(
          id: 2,
          name: 'كرتونة (12)',
          factor: 12,
          sellingPrice: 55,
          barcode: '6223000000012',
          isDefaultSale: false,
          availableStock: 10,
        ),
      ],
    ),
    PosProduct(
      id: 9002,
      name: 'خبز بلدي',
      barcode: '6223000000002',
      sku: 'DEMO-BREAD',
      category: 'مخبوزات',
      sellingPrice: 2.5,
      stockQuantity: 80,
      units: const [
        ProductUnit(
          id: 3,
          name: 'رغيف',
          factor: 1,
          sellingPrice: 2.5,
          barcode: '6223000000002',
          isDefaultSale: true,
          availableStock: 80,
        ),
      ],
    ),
    PosProduct(
      id: 9003,
      name: 'أرز بسمتي 1كجم',
      barcode: '6223000000003',
      sku: 'DEMO-RICE',
      category: 'بقالة',
      sellingPrice: 45,
      stockQuantity: 40,
      units: const [
        ProductUnit(
          id: 4,
          name: 'كيس',
          factor: 1,
          sellingPrice: 45,
          barcode: '6223000000003',
          isDefaultSale: true,
          availableStock: 40,
        ),
        ProductUnit(
          id: 5,
          name: 'شيكارة (10كجم)',
          factor: 10,
          sellingPrice: 420,
          barcode: '6223000000030',
          isDefaultSale: false,
          availableStock: 4,
        ),
      ],
    ),
    PosProduct(
      id: 9004,
      name: 'شاي أحمر فاخر',
      barcode: '6223000000004',
      sku: 'DEMO-TEA',
      category: 'بقالة',
      sellingPrice: 18,
      stockQuantity: 60,
      units: const [
        ProductUnit(
          id: 6,
          name: 'علبة',
          factor: 1,
          sellingPrice: 18,
          barcode: '6223000000004',
          isDefaultSale: true,
          availableStock: 60,
        ),
      ],
    ),
    PosProduct(
      id: 9005,
      name: 'زيت ذرة 1.6لتر',
      barcode: '6223000000005',
      sku: 'DEMO-OIL',
      category: 'بقالة',
      sellingPrice: 72,
      stockQuantity: 25,
      units: const [
        ProductUnit(
          id: 7,
          name: 'زجاجة',
          factor: 1,
          sellingPrice: 72,
          barcode: '6223000000005',
          isDefaultSale: true,
          availableStock: 25,
        ),
      ],
    ),
  ];
}

List<PosProduct> filterDemoCatalog(String query) {
  final q = query.trim().toLowerCase();
  final all = demoCatalogProducts();
  if (q.isEmpty) return all;
  return all.where((p) {
    return p.name.toLowerCase().contains(q) ||
        p.barcode.toLowerCase().contains(q) ||
        (p.sku?.toLowerCase().contains(q) ?? false) ||
        p.units.any((u) => (u.barcode ?? '').toLowerCase().contains(q));
  }).toList();
}
