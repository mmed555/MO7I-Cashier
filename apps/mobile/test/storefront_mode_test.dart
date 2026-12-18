import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/mo7i_api.dart';
import 'package:mo7i_mobile/auth/sanctum_auth.dart';
import 'package:mo7i_mobile/storefront/offers_page.dart';
import 'package:mo7i_mobile/storefront/storefront_home_page.dart';
import 'package:mo7i_mobile/storefront/storefront_orders_page.dart';
import 'package:mo7i_mobile/theme/muqtaren_theme.dart';

class _FakeCatalogClient implements CatalogProductsApi {
  _FakeCatalogClient(this._products);

  final List<CatalogProduct> _products;

  @override
  Future<CatalogProduct> getById(int id) async {
    return _products.firstWhere((p) => p.id == id);
  }

  @override
  Future<CatalogProductsResult> list({String? search, int perPage = 200}) async {
    final q = search?.trim().toLowerCase() ?? '';
    final filtered = q.isEmpty
        ? _products
        : _products.where((p) => p.name.toLowerCase().contains(q)).toList();
    return CatalogProductsResult(products: filtered, total: filtered.length);
  }
}

class _FakeSalesClient implements SalesInvoicesApi {
  _FakeSalesClient(this._invoices);

  final List<SalesInvoice> _invoices;

  @override
  Future<SalesInvoice> getById(int id) async {
    return _invoices.firstWhere((i) => i.id == id);
  }

  @override
  Future<SalesInvoicesResult> list({String? search, int perPage = 50}) async {
    return SalesInvoicesResult(invoices: _invoices, total: _invoices.length);
  }
}

class _FakePromotionsClient implements PromotionsApi {
  _FakePromotionsClient(this._promotions);

  final List<Promotion> _promotions;

  @override
  Future<Promotion> getById(int id) async {
    return _promotions.firstWhere((p) => p.id == id);
  }

  @override
  Future<PromotionsResult> list({String? search, int perPage = 50}) async {
    return PromotionsResult(promotions: _promotions, total: _promotions.length);
  }
}

class _ForbiddenPromotionsClient implements PromotionsApi {
  @override
  Future<Promotion> getById(int id) async {
    throw Mo7iApiException(statusCode: 403, message: 'Forbidden');
  }

  @override
  Future<PromotionsResult> list({String? search, int perPage = 50}) async {
    throw Mo7iApiException(statusCode: 403, message: 'Forbidden');
  }
}

void main() {
  const session = SanctumSession(
    token: 't',
    tenantId: 1,
    userName: 'cashier',
    userEmail: 'c@example.com',
  );

  testWidgets('storefront home browses catalog products', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: StorefrontHomePage(
              session: session,
              client: _FakeCatalogClient([
                const CatalogProduct(
                  id: 1,
                  name: 'شاي أخضر',
                  barcode: '100',
                  sellingPrice: 25,
                  category: 'مشروبات',
                  units: [],
                ),
              ]),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('واجهة المتجر'), findsOneWidget);
    expect(find.text('شاي أخضر'), findsOneWidget);
    expect(find.textContaining('25.00'), findsOneWidget);
  });

  testWidgets('storefront orders lists website invoices and opens detail',
      (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: StorefrontOrdersPage(
              session: session,
              client: _FakeSalesClient([
                const SalesInvoice(
                  id: 1,
                  invoiceNo: 'WEB-1',
                  status: 'completed',
                  paymentMethod: 'cash',
                  source: 'Website',
                  invoiceType: 'delivery',
                  clientName: 'عميل ويب',
                  totalNet: 80,
                  items: [
                    SalesInvoiceItem(
                      productName: 'شاي',
                      quantity: 2,
                      unitPrice: 40,
                      totalPrice: 80,
                    ),
                  ],
                ),
                const SalesInvoice(
                  id: 2,
                  invoiceNo: 'INV-POS',
                  status: 'completed',
                  paymentMethod: 'cash',
                  source: 'POS',
                  totalNet: 50,
                  items: [],
                ),
              ]),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('الطلبات'), findsOneWidget);
    expect(find.text('WEB-1'), findsOneWidget);
    expect(find.text('INV-POS'), findsNothing);

    await tester.tap(find.text('WEB-1'));
    await tester.pumpAndSettle();
    expect(find.text('بنود الطلب'), findsOneWidget);
    expect(find.text('شاي'), findsOneWidget);
  });

  testWidgets('offers page renders promotions', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: OffersPage(
              session: session,
              client: _FakePromotionsClient([
                const Promotion(
                  id: 1,
                  name: 'خصم الجمعة',
                  type: 'percentage',
                  isActive: true,
                  description: 'خصم 15%',
                ),
              ]),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('العروض'), findsOneWidget);
    expect(find.text('خصم الجمعة'), findsOneWidget);
    expect(find.textContaining('نسبة مئوية'), findsOneWidget);
  });

  testWidgets('offers page shows forbidden state', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: OffersPage(
              session: session,
              client: _ForbiddenPromotionsClient(),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('غير مصرح'), findsOneWidget);
  });
}
