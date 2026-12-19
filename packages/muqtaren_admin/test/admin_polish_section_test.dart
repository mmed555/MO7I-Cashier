import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:muqtaren_api/auth.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

const _session = SanctumSession(
  token: 'tok',
  tenantId: 1,
  userName: 'cashier',
  userEmail: 'c@example.com',
);

class _Media implements BulkMediaApi {
  bool? dryRun;
  List<int>? zipBytes;
  String? zipFilename;
  List<int>? csvBytes;

  @override
  Future<BulkMediaReport> bulkImportMedia({
    List<int>? zipBytes,
    String? zipFilename,
    List<int>? csvBytes,
    String? csvFilename,
    required bool dryRun,
  }) async {
    this.dryRun = dryRun;
    this.zipBytes = zipBytes;
    this.zipFilename = zipFilename;
    this.csvBytes = csvBytes;
    return const BulkMediaReport(
      dryRun: true,
      summary: BulkMediaSummary(
        total: 1,
        matchedUnits: 1,
        matchedProducts: 0,
        unmatched: 0,
        rejected: 0,
        imported: 0,
      ),
      items: [
        BulkMediaItem(
          source: '628100001024.jpg',
          status: 'matched_unit',
          targetType: 'unit',
          productName: 'بيبسي',
          unitName: 'كرتونة',
        ),
      ],
    );
  }
}

class _Customers implements CustomersApi, CustomersLedgerApi {
  int? dormantDays;

  @override
  Future<Customer> create(CustomerDraft draft) => throw UnimplementedError();

  @override
  Future<CustomerCollectionResult> collect(
    int id, {
    required double amount,
    String paymentMethod = 'cash',
    String? notes,
  }) => throw UnimplementedError();

  @override
  Future<CustomerDormant> dormant({int days = 30}) async {
    dormantDays = days;
    return CustomerDormant(
      days: days,
      count: 1,
      customers: [
        Customer(
          id: 4,
          name: 'خامل',
          phone1: '+20 100 000 0004',
          currentBalance: 0,
          salesInvoicesCount: 2,
        ),
      ],
    );
  }

  @override
  Future<Customer> getById(int id) => throw UnimplementedError();

  @override
  Future<CustomersResult> list({String? search, int perPage = 50}) async {
    return CustomersResult(
      customers: const [
        Customer(
          id: 1,
          name: 'آمن',
          phone1: '0101',
          currentBalance: 10,
          creditLimit: 100,
        ),
        Customer(
          id: 2,
          name: 'مدين',
          phone1: '0102',
          currentBalance: 90,
          creditLimit: 100,
        ),
        Customer(
          id: 3,
          name: 'متجاوز',
          phone1: '0103',
          currentBalance: 140,
          creditLimit: 100,
        ),
      ],
      total: 3,
    );
  }

  @override
  Future<CustomerDues> monthlyPayments() async => const CustomerDues();

  @override
  Future<Customer> postpone(
    int id, {
    required String postponedTo,
    required String reason,
  }) => throw UnimplementedError();

  @override
  Future<CustomerStatement> statement(int id) => throw UnimplementedError();

  @override
  Future<Customer> update(int id, CustomerDraft draft) =>
      throw UnimplementedError();
}

void main() {
  test('credit risk keeps customers at 80 percent and above', () {
    final risks = creditRiskCustomers(const [
      Customer(id: 1, name: 'آمن', phone1: '1', currentBalance: 10, creditLimit: 100),
      Customer(id: 2, name: 'مدين', phone1: '2', currentBalance: 80, creditLimit: 100),
      Customer(id: 3, name: 'بلا سقف', phone1: '3', currentBalance: 50),
    ]);
    expect(risks.map((row) => row.name), ['مدين']);
    expect(
      creditUsagePercent(
        const Customer(id: 3, name: 'متجاوز', phone1: '3', currentBalance: 140, creditLimit: 100),
      ),
      100,
    );
    final uri = whatsAppReactivationUri(
      const Customer(id: 4, name: 'خامل', phone1: '+20 100', currentBalance: 0),
    );
    expect(uri?.host, 'wa.me');
    expect(uri?.path, '/20100');
    expect(uri?.queryParameters['text'], contains('WELCOME10'));
    expect(whatsAppReactivationUri(const Customer(id: 5, name: 'بلا', phone1: '—', currentBalance: 0)), isNull);
  });

  testWidgets('products section dry-runs bulk media and copies the csv template', (tester) async {
    tester.view.physicalSize = const Size(1400, 4000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final media = _Media();
    String? copied;
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Scaffold(
          body: BulkMediaPage(
            api: media,
            readBytes: (path) async => path.endsWith('.zip')
                ? [0x50, 0x4B]
                : [0x73, 0x6B, 0x75],
            copyText: (text) async => copied = text,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('قواعد المطابقة'), findsOneWidget);
    await tester.tap(find.text('نسخ قالب CSV'));
    await tester.pumpAndSettle();
    expect(copied, contains('unit_barcode'));

    await tester.enterText(find.widgetWithText(TextField, 'مسار أرشيف ZIP'), '/tmp/photos.zip');
    await tester.enterText(find.widgetWithText(TextField, 'مسار CSV (اختياري)'), '/tmp/bind.csv');
    await tester.tap(find.text('فحص ومعاينة قبل الحفظ'));
    await tester.pumpAndSettle();

    expect(media.dryRun, isTrue);
    expect(media.zipBytes, [0x50, 0x4B]);
    expect(media.zipFilename, '/tmp/photos.zip');
    expect(media.csvBytes, isNotNull);
    expect(find.textContaining('بيبسي'), findsOneWidget);
    expect(find.textContaining('ربط بوحدة'), findsOneWidget);
    expect(find.textContaining('لم يُحفظ شيء'), findsOneWidget);
  });

  testWidgets('customers analytics shows credit risk and opens a whatsapp offer', (tester) async {
    tester.view.physicalSize = const Size(1400, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final api = _Customers();
    Uri? opened;
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Scaffold(
          body: CustomerAnalyticsPage(
            customers: api,
            ledger: api,
            openUri: (uri) async {
              opened = uri;
              return true;
            },
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('مدين'), findsOneWidget);
    expect(find.text('متجاوز'), findsOneWidget);
    expect(find.text('تجاوز السقف'), findsOneWidget);
    expect(find.text('آمن'), findsNothing);
    expect(find.text('خامل'), findsOneWidget);
    expect(find.textContaining('2 فاتورة'), findsOneWidget);

    await tester.tap(find.text('إرسال كوبون ترحيبي'));
    await tester.pumpAndSettle();
    expect(opened?.host, 'wa.me');
    expect(opened?.path, '/201000000004');
    expect(opened?.queryParameters['text'], contains('خامل'));

    await tester.tap(find.text('منذ 90 يوماً'));
    await tester.pumpAndSettle();
    expect(api.dormantDays, 90);
  });

  testWidgets('customers and products sections expose the new tabs', (tester) async {
    tester.view.physicalSize = const Size(1400, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final api = _Customers();
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Scaffold(
          body: CustomersSection(session: _session, client: api, ledger: api),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.widgetWithText(Tab, 'التحليلات'), findsOneWidget);

    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Scaffold(
          body: ProductsSection(
            session: _session,
            products: _EmptyProducts(),
            admin: _EmptyAdmin(),
            media: _Media(),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.widgetWithText(Tab, 'الوسائط'), findsOneWidget);
  });
}

class _EmptyProducts implements CatalogProductsApi {
  @override
  Future<CatalogProduct> getById(int id) => throw UnimplementedError();

  @override
  Future<CatalogProductsResult> list({String? search, int perPage = 200}) async {
    return const CatalogProductsResult(products: [], total: 0);
  }
}

class _EmptyAdmin implements ProductAdminApi {
  @override
  Future<List<ProductCategory>> categories() async => const [];

  @override
  Future<CatalogProduct> createProduct(ProductDraft draft) => throw UnimplementedError();

  @override
  Future<ProductCategory> createCategory({
    required String name,
    String? code,
    bool isActive = true,
  }) => throw UnimplementedError();

  @override
  Future<void> deleteCategory(int id) => throw UnimplementedError();

  @override
  Future<void> deleteProduct(int id) => throw UnimplementedError();

  @override
  Future<List<StockMovement>> movements(int productId) async => const [];

  @override
  Future<CatalogProduct> updateProduct(int id, ProductDraft draft) =>
      throw UnimplementedError();

  @override
  Future<ProductCategory> updateCategory(
    int id, {
    String? name,
    String? code,
    bool? isActive,
  }) => throw UnimplementedError();
}

