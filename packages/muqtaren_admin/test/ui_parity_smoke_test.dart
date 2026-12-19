import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:muqtaren_api/auth.dart';
import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:muqtaren_pos/muqtaren_pos.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';

class _RichReports implements ReportsApi {
  @override
  Future<DashboardSummary> dashboardSummary() async {
    return const DashboardSummary(
      todaySalesTotal: 1122.90,
      todayInvoicesCount: 2,
      treasuryBalance: 267855.74,
      lowStockCount: 1,
      recentInvoices: [
        DashboardRecentInvoice(
          id: 1,
          invoiceNumber: 'OFF-B3DB211E',
          totalAmount: 633.84,
          createdAt: '2026-12-19T13:42:00Z',
          cashierName: 'أحمد',
        ),
      ],
      lowStockItems: [
        DashboardLowStockItem(
          id: 10,
          name: 'زبادي المراعي طبيعي 105 جم',
          stockQuantity: 1,
          minStockLevel: 25,
        ),
      ],
    );
  }
}

class _OfflineProductsClient extends ProductsClient {
  _OfflineProductsClient()
      : super(
          baseUrl: 'http://example.test/api',
          token: 'tok',
          tenantId: 1,
        );

  @override
  Future<ProductsLoadResult> fetchProducts({String? search}) async {
    return const ProductsLoadResult(
      products: [
        PosProduct(
          id: 1,
          name: 'خبز بلدي',
          barcode: '1001',
          category: 'مخبوزات',
          sellingPrice: 5.0,
          stockQuantity: 12,
          units: [
            ProductUnit(
              name: 'رغيف',
              factor: 1,
              sellingPrice: 5.0,
              isDefaultSale: true,
            ),
          ],
        ),
        PosProduct(
          id: 2,
          name: 'زبادي المراعي طبيعي',
          barcode: '1002',
          category: 'ألبان',
          sellingPrice: 10.0,
          stockQuantity: 3,
          units: [
            ProductUnit(
              name: 'علبة',
              factor: 1,
              sellingPrice: 10.0,
              isDefaultSale: true,
            ),
          ],
        ),
      ],
      fromDemoCatalog: true,
    );
  }
}

const _stubSession = SanctumSession(
  token: 'tok',
  tenantId: 1,
  userName: 'أحمد محمود',
  userEmail: 'owner@store.test',
);

void main() {
  test('theme configures bundled Tajawal font', () {
    final light = buildMuqtarenTheme();
    final dark = buildMuqtarenDarkTheme();
    expect(light.textTheme.bodyMedium?.fontFamily, contains('Tajawal'));
    expect(dark.textTheme.bodyMedium?.fontFamily, contains('Tajawal'));
  });

  testWidgets('chrome adapts cleanly across desktop and phone', (tester) async {
    var selected = 0;
    Widget buildShell() => MaterialApp(
          theme: buildMuqtarenTheme(),
          home: StatefulBuilder(
            builder: (context, setState) {
              return MuqtarenMerchantChrome(
                platformLabel: 'اختبار',
                userName: 'أحمد محمود',
                tenantId: 1,
                modes: const [
                  MqModeOption(
                    id: 'pos',
                    label: 'نقطة البيع',
                    icon: Icons.point_of_sale_rounded,
                  ),
                  MqModeOption(
                    id: 'storefront',
                    label: 'المتجر',
                    icon: Icons.storefront_rounded,
                  ),
                ],
                selectedModeId: 'pos',
                onModeChanged: (_) {},
                modules: const [
                  MqNavModule(
                    label: 'لوحة القيادة',
                    icon: Icons.dashboard_outlined,
                    group: 'العمليات السريعة',
                  ),
                  MqNavModule(
                    label: 'نقطة البيع',
                    icon: Icons.point_of_sale_outlined,
                    group: 'العمليات السريعة',
                  ),
                  MqNavModule(
                    label: 'المنتجات',
                    icon: Icons.inventory_2_outlined,
                    group: 'المخزون',
                  ),
                  MqNavModule(
                    label: 'المبيعات',
                    icon: Icons.receipt_long_outlined,
                    group: 'المبيعات',
                  ),
                  MqNavModule(
                    label: 'الإعدادات',
                    icon: Icons.settings_outlined,
                    group: 'النظام',
                  ),
                ],
                selectedIndex: selected,
                onSelectIndex: (i) => setState(() => selected = i),
                onLogout: () {},
                onQuickPos: () => setState(() => selected = 1),
                bottomNavIndices: const [0, 1, 2, 3],
                syncAction: const MuqtarenStatusPill(
                  label: 'متزامن',
                  icon: Icons.cloud_done_outlined,
                ),
                body: const Center(child: Text('محتوى')),
              );
            },
          ),
        );

    // Desktop 1440x900
    tester.view.physicalSize = const Size(1440, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(buildShell());
    await tester.pumpAndSettle();
    expect(find.text('شاشة الكاشير السريع'), findsOneWidget);

    // Collapse desktop sidebar
    await tester.tap(find.byTooltip('طي القائمة'));
    await tester.pumpAndSettle();
    expect(find.byTooltip('توسيع القائمة'), findsOneWidget);

    // Mobile 390x844 with bottom nav + RTL Drawer
    tester.view.physicalSize = const Size(390, 844);
    await tester.pumpWidget(buildShell());
    await tester.pumpAndSettle();
    expect(find.text('المزيد'), findsOneWidget);
    await tester.tap(find.text('المزيد'));
    await tester.pumpAndSettle();
    expect(find.text('أحمد محمود'), findsOneWidget);
  });

  testWidgets('dashboard renders without overflow on phone and dark desktop', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    // Phone light
    tester.view.physicalSize = const Size(390, 844);
    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('light'),
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: AdminDashboardPage(
              session: _stubSession,
              client: _RichReports(),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('267,855.74 ج.م'), findsOneWidget);
    expect(find.text('1,122.90 ج.م'), findsOneWidget);

    // Desktop dark
    tester.view.physicalSize = const Size(1280, 800);
    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('dark'),
        theme: buildMuqtarenDarkTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: AdminDashboardPage(
              session: _stubSession,
              client: _RichReports(),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('OFF-B3DB211E'), findsOneWidget);
  });

  testWidgets('POS renders category chips, mobile cart bar, and cart sheet', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final queue = SyncQueueManager(
      tenantId: 1,
      terminalId: 'SMOKE',
      storage: MemorySyncStorageAdapter(),
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: PosPage(
              session: _stubSession,
              syncQueue: queue,
              productsClient: _OfflineProductsClient(),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('الكل'), findsOneWidget);
    expect(find.text('مخبوزات'), findsOneWidget);

    await tester.tap(find.textContaining('خبز بلدي'));
    await tester.pumpAndSettle();

    expect(find.text('عرض السلة والدفع'), findsOneWidget);
    await tester.tap(find.text('عرض السلة والدفع'));
    await tester.pumpAndSettle();

    expect(find.text('السلة'), findsOneWidget);
    expect(find.text('نقدي'), findsOneWidget);
  });
}
