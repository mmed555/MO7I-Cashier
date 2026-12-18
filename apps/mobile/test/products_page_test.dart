import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/mo7i_api.dart';
import 'package:mo7i_mobile/auth/sanctum_auth.dart';
import 'package:mo7i_mobile/catalog/products_page.dart';
import 'package:mo7i_mobile/theme/muqtaren_theme.dart';

class _FakeProductsClient implements CatalogProductsApi {
  _FakeProductsClient(this._products);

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

void main() {
  const session = SanctumSession(
    token: 't',
    tenantId: 1,
    userName: 'cashier',
    userEmail: 'c@example.com',
  );

  final sample = [
    CatalogProduct(
      id: 1,
      name: 'أرز',
      barcode: '100',
      sku: 'PRD-1',
      category: 'بقالة',
      sellingPrice: 40,
      stockQuantity: 5,
      units: const [
        CatalogProductUnit(
          name: 'كيس',
          factor: 1,
          sellingPrice: 40,
          isDefaultSale: true,
          barcode: '100',
        ),
      ],
    ),
  ];

  testWidgets('products list renders rows from client', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildMuqtarenTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: ProductsPage(
              session: session,
              client: _FakeProductsClient(sample),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('المنتجات'), findsOneWidget);
    expect(find.text('أرز'), findsOneWidget);
  });
}
