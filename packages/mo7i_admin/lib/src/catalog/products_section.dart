import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import 'barcodes_page.dart';
import 'bulk_media_page.dart';
import 'categories_page.dart';
import 'expiries_page.dart';
import 'movement_page.dart';
import 'products_page.dart';

/// المخزون والأصناف — list, categories, barcodes, movement, expiries, bulk media.
class ProductsSection extends StatefulWidget {
  const ProductsSection({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.products,
    this.admin,
    this.media,
    this.readMediaBytes,
    this.now,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final CatalogProductsApi? products;
  final ProductAdminApi? admin;
  final BulkMediaApi? media;
  final Future<List<int>> Function(String path)? readMediaBytes;
  final DateTime? now;

  @override
  State<ProductsSection> createState() => _ProductsSectionState();
}

class _ProductsSectionState extends State<ProductsSection> {
  late final CatalogProductsApi _products;
  late final ProductAdminApi _admin;
  late final BulkMediaApi _media;

  @override
  void initState() {
    super.initState();
    _products = widget.products ??
        CatalogProductsClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _admin = widget.admin ??
        ProductAdminClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _media = widget.media ??
        (_admin is BulkMediaApi ? _admin as BulkMediaApi : _UnwiredBulkMedia());
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: DefaultTabController(
        length: 6,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              tabs: [
                Tab(text: 'الأصناف'),
                Tab(text: 'التصنيفات'),
                Tab(text: 'الباركود'),
                Tab(text: 'الحركة'),
                Tab(text: 'الصلاحية'),
                Tab(text: 'الوسائط'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  ProductsPage(
                    session: widget.session,
                    apiBaseUrl: widget.apiBaseUrl,
                    client: _products,
                    admin: _admin,
                  ),
                  CategoriesPage(admin: _admin),
                  BarcodesPage(products: _products, admin: _admin),
                  MovementPage(products: _products, admin: _admin),
                  ExpiriesPage(products: _products, now: widget.now),
                  BulkMediaPage(api: _media, readBytes: widget.readMediaBytes),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _UnwiredBulkMedia implements BulkMediaApi {
  @override
  Future<BulkMediaReport> bulkImportMedia({
    List<int>? zipBytes,
    String? zipFilename,
    List<int>? csvBytes,
    String? csvFilename,
    required bool dryRun,
  }) {
    throw Mo7iApiException(
      statusCode: 500,
      message: 'استيراد الوسائط غير موصول',
    );
  }
}
