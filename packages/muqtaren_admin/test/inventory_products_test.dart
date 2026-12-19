import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:muqtaren_api/auth.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

class _Products implements CatalogProductsApi {
  _Products(this.rows);
  final List<CatalogProduct> rows;

  @override
  Future<CatalogProduct> getById(int id) async => rows.firstWhere((row) => row.id == id);

  @override
  Future<CatalogProductsResult> list({String? search, int perPage = 200}) async {
    return CatalogProductsResult(products: rows, total: rows.length);
  }
}

class _Admin implements ProductAdminApi {
  _Admin(this.categoryRows);
  final List<ProductCategory> categoryRows;
  ProductDraft? created;
  int deleted = 0;

  @override
  Future<List<ProductCategory>> categories() async => categoryRows;

  @override
  Future<CatalogProduct> createProduct(ProductDraft draft) async {
    created = draft;
    return CatalogProduct(
      id: 99,
      name: draft.name,
      barcode: draft.barcode ?? '',
      sellingPrice: draft.sellingPrice ?? 0,
      units: const [],
    );
  }

  @override
  Future<void> deleteProduct(int id) async => deleted++;

  @override
  Future<List<StockMovement>> movements(int productId) async {
    return const [
      StockMovement(id: 1, type: 'in', quantity: 4, warehouseName: 'الرئيسي'),
    ];
  }

  @override
  Future<CatalogProduct> updateProduct(int id, ProductDraft draft) async {
    return CatalogProduct(id: id, name: draft.name, barcode: '', sellingPrice: 0, units: const []);
  }

  @override
  Future<ProductCategory> createCategory({
    required String name,
    String? code,
    bool isActive = true,
  }) async {
    return ProductCategory(id: 1, name: name);
  }

  @override
  Future<void> deleteCategory(int id) async {}

  @override
  Future<ProductCategory> updateCategory(int id, {String? name, String? code, bool? isActive}) async {
    return ProductCategory(id: id, name: name ?? 'تصنيف');
  }
}

class _Warehouses implements CatalogWarehousesApi {
  @override
  Future<CatalogWarehousesResult> list({String? search}) async {
    return const CatalogWarehousesResult(
      warehouses: [
        CatalogWarehouse(id: 1, name: 'الرئيسي', code: 'WH-1', totalStock: 10, inventoryCount: 2),
        CatalogWarehouse(id: 2, name: 'الفرع', code: 'WH-2'),
      ],
      total: 2,
    );
  }
}

class _Inventory implements InventoryApi {
  int approved = 0;

  @override
  Future<StockTransfer> approveTransfer(int id) async {
    approved++;
    return _transfer();
  }

  @override
  Future<List<StockAuditRecord>> audits() async => [_audit()];

  @override
  Future<StockAuditRecord> completeAudit(int id) async => _audit();

  @override
  Future<WasteRecord> createWaste({
    required int warehouseId,
    required int productId,
    required double quantity,
    required String reason,
    String? notes,
  }) async => _waste();

  @override
  Future<CatalogWarehouse> createWarehouse(WarehouseDraft draft) async {
    return CatalogWarehouse(id: 3, name: draft.name);
  }

  @override
  Future<StockTransfer> createTransfer({
    required int fromWarehouseId,
    required int toWarehouseId,
    required int productId,
    required double quantity,
    String? notes,
  }) async => _transfer();

  @override
  Future<StockAuditRecord> getAudit(int id) async => _audit();

  @override
  Future<LowStockReport> lowStock() async {
    return const LowStockReport(
      alerts: [
        LowStockAlert(
          productName: 'حليب',
          warehouseName: 'الرئيسي',
          currentStock: 1,
          minStockLevel: 5,
          shortageQuantity: 4,
          urgency: 'high',
        ),
      ],
      totalAlerts: 1,
      criticalCount: 0,
    );
  }

  @override
  Future<StockTransfer> receiveTransfer(int id) async => _transfer();

  @override
  Future<StockTransfer> rejectTransfer(int id, {String? reason}) async => _transfer();

  @override
  Future<StockAuditRecord> startAudit({
    required int warehouseId,
    String type = 'guided',
    String? notes,
  }) async => _audit();

  @override
  Future<List<StockMovement>> transactions() async => const [];

  @override
  Future<List<StockTransfer>> transfers({String? status}) async => [_transfer()];

  @override
  Future<StockAuditRecord> updateAuditItems(int id, List<CountedAuditLine> items) async => _audit();

  @override
  Future<WasteRecord> updateWasteStatus(int id, String disposalStatus) async => _waste();

  @override
  Future<void> adjustStock({
    required int warehouseId,
    required int productId,
    required String type,
    required double quantity,
    String? notes,
  }) async {}

  @override
  Future<List<WarehouseStockLine>> warehouseStock(int warehouseId) async {
    return const [
      WarehouseStockLine(id: 1, productId: 4, productName: 'أرز', quantity: 8, barcode: '100'),
    ];
  }

  @override
  Future<List<WasteRecord>> waste({String? reason}) async => [_waste()];

  @override
  Future<WasteStats> wasteStats() async {
    return const WasteStats(totalRecords: 1, totalLoss: 12, totalUnits: 1);
  }

  StockTransfer _transfer() {
    return const StockTransfer(
      id: 3,
      number: 'TRF-20261218-0001',
      status: 'pending',
      fromWarehouseId: 1,
      toWarehouseId: 2,
      fromName: 'الرئيسي',
      toName: 'الفرع',
      items: [
        StockTransferItem(id: 1, productId: 4, productName: 'أرز', quantity: 2),
      ],
    );
  }

  StockAuditRecord _audit() {
    return const StockAuditRecord(
      id: 8,
      number: 'AUD-20261218-0001',
      status: 'in_progress',
      type: 'guided',
      warehouseId: 1,
      warehouseName: 'الرئيسي',
      countedItems: 1,
      totalVariance: 0,
      items: [
        StockAuditLine(
          productId: 4,
          productName: 'أرز',
          systemQuantity: 8,
          countedQuantity: 8,
          variance: 0,
        ),
      ],
    );
  }

  WasteRecord _waste() {
    return const WasteRecord(
      id: 2,
      trackingNumber: 'DMG-1',
      productId: 5,
      productName: 'لبن منتهي',
      warehouseId: 1,
      warehouseName: 'الرئيسي',
      quantity: 1,
      totalCost: 12,
      reason: 'expired',
      disposalStatus: 'pending',
    );
  }
}

const _session = SanctumSession(
  token: 't',
  tenantId: 1,
  userName: 'cashier',
  userEmail: 'c@example.com',
);

CatalogProduct _product({
  required int id,
  required String name,
  String? expiry,
  String barcode = '100',
}) {
  return CatalogProduct(
    id: id,
    name: name,
    barcode: barcode,
    sellingPrice: 10,
    expiryDate: expiry,
    stockQuantity: 4,
    units: const [
      CatalogProductUnit(name: 'قطعة', factor: 1, sellingPrice: 10, isDefaultSale: true, barcode: '100'),
    ],
  );
}

void main() {
  test('expiry buckets follow calendar days', () {
    final now = DateTime(2026, 12, 18);
    expect(expiryBucket(DateTime(2026, 12, 17), now), ExpiryBucket.expired);
    expect(expiryBucket(DateTime(2026, 12, 18), now), ExpiryBucket.soon);
    expect(expiryBucket(DateTime(2027, 2, 1), now), ExpiryBucket.later);
    final dated = productsWithExpiry([
      _product(id: 1, name: 'ملح'),
      _product(id: 2, name: 'لبن', expiry: '2026-12-01'),
    ]);
    expect(dated.map((row) => row.name), ['لبن']);
  });

  testWidgets('products section creates a product and shows categories and expiries', (tester) async {
    tester.view.physicalSize = const Size(1400, 1100);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final admin = _Admin(const [ProductCategory(id: 4, name: 'ألبان', productsCount: 2, code: 'CAT-001')]);
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Scaffold(
          body: ProductsSection(
            session: _session,
            products: _Products([
              _product(id: 1, name: 'ملح'),
              _product(id: 2, name: 'لبن', expiry: '2026-12-01'),
            ]),
            admin: admin,
            now: DateTime(2026, 12, 18),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('المنتجات'), findsOneWidget);
    expect(find.text('لبن'), findsOneWidget);

    await tester.tap(find.widgetWithText(Tab, 'التصنيفات'));
    await tester.pumpAndSettle();
    expect(find.text('ألبان'), findsOneWidget);
    expect(find.textContaining('CAT-001'), findsOneWidget);

    await tester.tap(find.widgetWithText(Tab, 'الصلاحية'));
    await tester.pumpAndSettle();
    expect(find.text('لبن'), findsOneWidget);
    expect(find.textContaining('منتهية'), findsWidgets);
    expect(find.text('ملح'), findsNothing);

    await tester.tap(find.widgetWithText(Tab, 'الأصناف'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('منتج جديد'));
    await tester.pumpAndSettle();
    expect(find.text('اسم الصنف'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextFormField, 'اسم الصنف'), 'شاي');
    await tester.tap(find.text('حفظ'));
    await tester.pumpAndSettle();
    expect(admin.created?.name, 'شاي');
  });

  testWidgets('inventory section shows alerts, transfers, audits, and waste', (tester) async {
    tester.view.physicalSize = const Size(1400, 1100);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final inventory = _Inventory();
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        darkTheme: buildMuqtarenDarkTheme(),
        home: Scaffold(
          body: InventorySection(
            session: _session,
            products: _Products([_product(id: 4, name: 'أرز')]),
            warehouses: _Warehouses(),
            inventory: inventory,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('مؤشرات المخزون'), findsOneWidget);
    expect(find.text('حليب'), findsOneWidget);
    expect(find.textContaining('مرتفع'), findsOneWidget);

    await tester.tap(find.widgetWithText(Tab, 'المخازن'));
    await tester.pumpAndSettle();
    expect(find.text('الرئيسي'), findsWidgets);
    await tester.tap(find.text('الرئيسي').first);
    await tester.pumpAndSettle();
    expect(find.text('أرز'), findsOneWidget);
    Navigator.of(tester.element(find.text('أرز'))).pop();
    await tester.pumpAndSettle();

    await tester.tap(find.widgetWithText(Tab, 'التحويلات'));
    await tester.pumpAndSettle();
    expect(find.textContaining('TRF-20261218-0001'), findsOneWidget);
    await tester.tap(find.text('اعتماد'));
    await tester.pumpAndSettle();
    expect(inventory.approved, 1);

    await tester.tap(find.widgetWithText(Tab, 'الجرد'));
    await tester.pumpAndSettle();
    expect(find.textContaining('AUD-20261218-0001'), findsOneWidget);

    await tester.tap(find.widgetWithText(Tab, 'الهدر'));
    await tester.pumpAndSettle();
    expect(find.textContaining('لبن منتهي'), findsOneWidget);
    expect(find.textContaining('منتهي الصلاحية'), findsWidgets);
  });
}
