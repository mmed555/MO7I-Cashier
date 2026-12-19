import '../json_helpers.dart';
import '../inventory/inventory_models.dart';
import 'bulk_media.dart';
import 'muqtaren_http.dart';
import 'product.dart';

/// Tenant product category from `GET /api/product-categories`.
class ProductCategory {
  const ProductCategory({
    required this.id,
    required this.name,
    this.code,
    this.parentId,
    this.productsCount = 0,
    this.isActive = true,
    this.sortOrder = 0,
  });

  final int id;
  final String name;
  final String? code;
  final int? parentId;
  final int productsCount;
  final bool isActive;
  final int sortOrder;

  factory ProductCategory.fromJson(Map<String, dynamic> json) {
    return ProductCategory(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'تصنيف').toString(),
      code: json['code']?.toString(),
      parentId: asInt(json['parent_id']) ?? asInt(json['parentId']),
      productsCount: asInt(json['products_count']) ?? asInt(json['productsCount']) ?? 0,
      isActive: json.containsKey('is_active')
          ? asBool(json['is_active'], fallback: true)
          : true,
      sortOrder: asInt(json['sort_order']) ?? 0,
    );
  }
}

/// Writable product fields accepted by `POST/PUT /api/products`.
class ProductDraft {
  const ProductDraft({
    required this.name,
    this.barcode,
    this.setBarcode = false,
    this.sku,
    this.categoryId,
    this.sellingPrice,
    this.purchasePrice,
    this.stockQuantity,
    this.minStockLevel,
    this.unit,
    this.expiryDate,
    this.setExpiry = false,
    this.isTaxable,
    this.isScaleItem,
    this.description,
  });

  final String name;
  final String? barcode;
  final bool setBarcode;
  final String? sku;
  final int? categoryId;
  final double? sellingPrice;
  final double? purchasePrice;
  final double? stockQuantity;
  final double? minStockLevel;
  final String? unit;
  final String? expiryDate;
  final bool setExpiry;
  final bool? isTaxable;
  final bool? isScaleItem;
  final String? description;

  Map<String, dynamic> toJson() {
    final map = <String, dynamic>{'name': name.trim()};
    void putText(String key, String? value) {
      final trimmed = value?.trim();
      if (trimmed == null || trimmed.isEmpty) return;
      map[key] = trimmed;
    }

    if (setBarcode) {
      final trimmed = barcode?.trim() ?? '';
      map['barcode'] = trimmed.isEmpty ? null : trimmed;
    } else {
      putText('barcode', barcode);
    }
    putText('sku', sku);
    if (categoryId != null) map['category_id'] = categoryId;
    if (sellingPrice != null) {
      map['selling_price'] = sellingPrice;
      map['sale_price'] = sellingPrice;
      map['price'] = sellingPrice;
    }
    if (purchasePrice != null) map['purchase_price'] = purchasePrice;
    if (stockQuantity != null) map['stock_quantity'] = stockQuantity;
    if (minStockLevel != null) map['min_stock_level'] = minStockLevel;
    putText('unit', unit);
    if (setExpiry) {
      final trimmed = expiryDate?.trim() ?? '';
      map['expiry_date'] = trimmed.isEmpty ? null : trimmed;
    } else {
      putText('expiry_date', expiryDate);
    }
    if (isTaxable != null) map['is_taxable'] = isTaxable;
    if (isScaleItem != null) map['is_scale_item'] = isScaleItem;
    putText('description', description);
    return map;
  }
}

/// Product writes, categories, and per-product stock movements.
abstract class ProductAdminApi {
  Future<CatalogProduct> createProduct(ProductDraft draft);
  Future<CatalogProduct> updateProduct(int id, ProductDraft draft);
  Future<void> deleteProduct(int id);
  Future<List<StockMovement>> movements(int productId);
  Future<List<ProductCategory>> categories();
  Future<ProductCategory> createCategory({
    required String name,
    String? code,
    bool isActive = true,
  });
  Future<ProductCategory> updateCategory(
    int id, {
    String? name,
    String? code,
    bool? isActive,
  });
  Future<void> deleteCategory(int id);
}

class ProductAdminClient implements ProductAdminApi, BulkMediaApi {
  ProductAdminClient({required this.http});

  ProductAdminClient.fromSession({
    required String baseUrl,
    required String token,
    required int tenantId,
    Duration timeout = const Duration(seconds: 12),
  }) : http = MuqtarenHttpClient(
          baseUrl: baseUrl,
          token: token,
          tenantId: tenantId,
          timeout: timeout,
        );

  final MuqtarenHttpClient http;

  CatalogProduct _product(Object? decoded) {
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(statusCode: 500, message: 'Malformed product payload');
    }
    return CatalogProduct.fromJson(map);
  }

  ProductCategory _category(Object? decoded) {
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(statusCode: 500, message: 'Malformed category payload');
    }
    return ProductCategory.fromJson(map);
  }

  @override
  Future<CatalogProduct> createProduct(ProductDraft draft) async {
    final decoded = await http.sendJson('POST', '/products', jsonBody: draft.toJson());
    return _product(decoded);
  }

  @override
  Future<CatalogProduct> updateProduct(int id, ProductDraft draft) async {
    final decoded = await http.sendJson('PUT', '/products/$id', jsonBody: draft.toJson());
    return _product(decoded);
  }

  @override
  Future<void> deleteProduct(int id) async {
    await http.sendJson('DELETE', '/products/$id');
  }

  @override
  Future<List<StockMovement>> movements(int productId) async {
    final decoded = await http.getJson('/products/$productId/movements');
    return unwrapObjectList(decoded).map(StockMovement.fromJson).toList();
  }

  @override
  Future<List<ProductCategory>> categories() async {
    final decoded = await http.getJson('/product-categories');
    return unwrapObjectList(decoded).map(ProductCategory.fromJson).toList();
  }

  @override
  Future<ProductCategory> createCategory({
    required String name,
    String? code,
    bool isActive = true,
  }) async {
    final body = <String, dynamic>{
      'name': name.trim(),
      'is_active': isActive,
    };
    if (code != null && code.trim().isNotEmpty) body['code'] = code.trim();
    final decoded = await http.sendJson('POST', '/product-categories', jsonBody: body);
    return _category(decoded);
  }

  @override
  Future<ProductCategory> updateCategory(
    int id, {
    String? name,
    String? code,
    bool? isActive,
  }) async {
    final body = <String, dynamic>{};
    if (name != null) body['name'] = name.trim();
    if (code != null) body['code'] = code.trim();
    if (isActive != null) body['is_active'] = isActive;
    final decoded = await http.sendJson('PUT', '/product-categories/$id', jsonBody: body);
    return _category(decoded);
  }

  @override
  Future<void> deleteCategory(int id) async {
    await http.sendJson('DELETE', '/product-categories/$id');
  }

  @override
  Future<BulkMediaReport> bulkImportMedia({
    List<int>? zipBytes,
    String? zipFilename,
    List<int>? csvBytes,
    String? csvFilename,
    required bool dryRun,
  }) async {
    final decoded = await http.postFiles(
      '/products/media/bulk-import',
      fields: {'dry_run': dryRun ? 'true' : 'false'},
      files: bulkMediaParts(
        zipBytes: zipBytes,
        zipFilename: zipFilename,
        csvBytes: csvBytes,
        csvFilename: csvFilename,
      ),
      timeout: const Duration(minutes: 2),
    );
    return BulkMediaReport.fromJson(jsonMap(decoded));
  }
}
