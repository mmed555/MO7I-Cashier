import '../json_helpers.dart';

/// Sale/purchase unit row from Laravel `units[]` (or a synthetic base unit).
class CatalogProductUnit {
  const CatalogProductUnit({
    this.id,
    required this.name,
    required this.factor,
    required this.sellingPrice,
    this.barcode,
    this.isDefaultSale = false,
    this.availableStock,
    this.purchasePrice,
  });

  final int? id;
  final String name;
  final double factor;
  final double sellingPrice;
  final String? barcode;
  final bool isDefaultSale;
  final double? availableStock;
  final double? purchasePrice;

  factory CatalogProductUnit.fromJson(Map<String, dynamic> json) {
    return CatalogProductUnit(
      id: asInt(json['id']),
      name: (json['name'] ?? 'قطعة').toString(),
      factor: asDouble(json['factor']) ?? 1.0,
      sellingPrice: asDouble(json['selling_price']) ??
          asDouble(json['sellingPrice']) ??
          0,
      barcode: json['barcode']?.toString(),
      isDefaultSale:
          asBool(json['is_default_sale']) || asBool(json['isDefaultSale']),
      availableStock: asDouble(json['available_stock']) ??
          asDouble(json['availableStock']),
      purchasePrice: asDouble(json['purchase_price']) ??
          asDouble(json['purchasePrice']),
    );
  }
}

/// Tenant product row from `GET /api/products` / `GET /api/products/{id}`.
class CatalogProduct {
  const CatalogProduct({
    required this.id,
    required this.name,
    required this.barcode,
    required this.sellingPrice,
    required this.units,
    this.sku,
    this.category,
    this.categoryId,
    this.stockQuantity = 0,
    this.minStockLevel = 0,
    this.purchasePrice = 0,
    this.isTaxable = true,
    this.isScaleItem = false,
    this.isActive = true,
    this.taxRate,
    this.imageUrl,
    this.expiryDate,
    this.description,
    this.unit,
  });

  final int id;
  final String name;
  final String barcode;
  final String? sku;
  final String? category;
  final int? categoryId;
  final double sellingPrice;
  final double stockQuantity;
  final double minStockLevel;
  final double purchasePrice;
  final bool isTaxable;
  final bool isScaleItem;
  final bool isActive;
  final double? taxRate;
  final String? imageUrl;
  final String? expiryDate;
  final String? description;
  final String? unit;
  final List<CatalogProductUnit> units;

  CatalogProductUnit get defaultSaleUnit {
    for (final unit in units) {
      if (unit.isDefaultSale) return unit;
    }
    if (units.isNotEmpty) return units.first;
    return CatalogProductUnit(
      name: 'قطعة',
      factor: 1,
      sellingPrice: sellingPrice,
      isDefaultSale: true,
      barcode: barcode,
      availableStock: stockQuantity,
    );
  }

  factory CatalogProduct.fromJson(Map<String, dynamic> json) {
    final salePrice = asDouble(json['selling_price']) ??
        asDouble(json['sale_price']) ??
        asDouble(json['price']) ??
        0;
    final rawUnits = json['units'];
    final units = <CatalogProductUnit>[];
    if (rawUnits is List) {
      for (final item in rawUnits) {
        if (item is Map<String, dynamic>) {
          units.add(CatalogProductUnit.fromJson(item));
        } else if (item is Map) {
          units.add(
            CatalogProductUnit.fromJson(Map<String, dynamic>.from(item)),
          );
        }
      }
    }
    if (units.isEmpty) {
      units.add(
        CatalogProductUnit(
          name: (json['unit'] ?? 'قطعة').toString(),
          factor: 1,
          sellingPrice: salePrice,
          isDefaultSale: true,
          barcode: json['barcode']?.toString(),
          availableStock: asDouble(json['stock_quantity']),
        ),
      );
    }

    final rawExpiry = json['expiry_date'] ?? json['expiryDate'];
    final expiryText = rawExpiry?.toString().trim();

    return CatalogProduct(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'منتج').toString(),
      barcode: (json['barcode'] ?? '').toString(),
      sku: json['sku']?.toString(),
      category: (json['category_name'] ?? json['category'])?.toString(),
      categoryId: asInt(json['category_id']) ?? asInt(json['categoryId']),
      sellingPrice: salePrice,
      stockQuantity: asDouble(json['stock_quantity']) ??
          asDouble(json['stockQuantity']) ??
          0,
      minStockLevel: asDouble(json['min_stock_level']) ??
          asDouble(json['minStockLevel']) ??
          0,
      purchasePrice: asDouble(json['purchase_price']) ??
          asDouble(json['purchasePrice']) ??
          0,
      isTaxable: json['is_taxable'] != false && json['isTaxable'] != false,
      isScaleItem: asBool(json['is_scale_item']) || asBool(json['isScaleItem']),
      isActive: json.containsKey('is_active')
          ? asBool(json['is_active'], fallback: true)
          : json.containsKey('isActive')
              ? asBool(json['isActive'], fallback: true)
              : true,
      taxRate: asDouble(json['tax_rate']) ?? asDouble(json['taxRate']),
      imageUrl: (json['image_url'] ?? json['thumbnail_url'] ?? json['image'])
          ?.toString(),
      expiryDate: (expiryText == null || expiryText.isEmpty) ? null : expiryText,
      description: json['description']?.toString(),
      unit: json['unit']?.toString(),
      units: units,
    );
  }
}
