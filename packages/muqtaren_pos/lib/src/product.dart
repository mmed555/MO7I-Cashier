/// Sale unit for a product (Laravel `units[]` row or synthetic base unit).
class ProductUnit {
  const ProductUnit({
    this.id,
    required this.name,
    required this.factor,
    required this.sellingPrice,
    this.barcode,
    this.isDefaultSale = false,
    this.availableStock,
  });

  final int? id;
  final String name;
  final double factor;
  final double sellingPrice;
  final String? barcode;
  final bool isDefaultSale;
  final double? availableStock;

  factory ProductUnit.fromJson(Map<String, dynamic> json) {
    return ProductUnit(
      id: _asInt(json['id']),
      name: (json['name'] ?? 'قطعة').toString(),
      factor: _asDouble(json['factor']) ?? 1.0,
      sellingPrice: _asDouble(json['selling_price']) ??
          _asDouble(json['sellingPrice']) ??
          0,
      barcode: json['barcode']?.toString(),
      isDefaultSale: json['is_default_sale'] == true ||
          json['isDefaultSale'] == true,
      availableStock: _asDouble(json['available_stock']) ??
          _asDouble(json['availableStock']),
    );
  }
}

/// Product catalog row for POS browse/search.
class PosProduct {
  const PosProduct({
    required this.id,
    required this.name,
    required this.barcode,
    required this.sellingPrice,
    required this.units,
    this.sku,
    this.category,
    this.stockQuantity = 0,
    this.isTaxable = true,
    this.taxRate,
    this.imageUrl,
  });

  final int id;
  final String name;
  final String barcode;
  final String? sku;
  final String? category;
  final double sellingPrice;
  final double stockQuantity;
  final bool isTaxable;
  final double? taxRate;
  final String? imageUrl;
  final List<ProductUnit> units;

  ProductUnit get defaultSaleUnit {
    for (final u in units) {
      if (u.isDefaultSale) return u;
    }
    if (units.isNotEmpty) return units.first;
    return ProductUnit(
      name: 'قطعة',
      factor: 1,
      sellingPrice: sellingPrice,
      isDefaultSale: true,
      barcode: barcode,
    );
  }

  factory PosProduct.fromJson(Map<String, dynamic> json) {
    final salePrice = _asDouble(json['selling_price']) ??
        _asDouble(json['sale_price']) ??
        _asDouble(json['price']) ??
        0;
    final rawUnits = json['units'];
    final units = <ProductUnit>[];
    if (rawUnits is List) {
      for (final item in rawUnits) {
        if (item is Map<String, dynamic>) {
          units.add(ProductUnit.fromJson(item));
        } else if (item is Map) {
          units.add(ProductUnit.fromJson(Map<String, dynamic>.from(item)));
        }
      }
    }
    if (units.isEmpty) {
      units.add(
        ProductUnit(
          name: (json['unit'] ?? 'قطعة').toString(),
          factor: 1,
          sellingPrice: salePrice,
          isDefaultSale: true,
          barcode: json['barcode']?.toString(),
          availableStock: _asDouble(json['stock_quantity']),
        ),
      );
    }

    String? imageUrl = _nonEmpty(json['thumbnail_url']) ??
        _nonEmpty(json['image_url']);
    if (imageUrl == null && json['images'] is List) {
      final list = json['images'] as List;
      for (final entry in list) {
        if (entry is Map) {
          imageUrl = _nonEmpty(entry['thumbnail_url']) ?? _nonEmpty(entry['url']);
          if (imageUrl != null) break;
        }
      }
    }

    final rawCategory = json['category_name'] ?? json['category'];
    final String? category = rawCategory is Map
        ? _nonEmpty(rawCategory['name'])
        : _nonEmpty(rawCategory);

    return PosProduct(
      id: _asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'منتج').toString(),
      barcode: (json['barcode'] ?? '').toString(),
      sku: json['sku']?.toString(),
      category: category,
      sellingPrice: salePrice,
      stockQuantity: _asDouble(json['stock_quantity']) ??
          _asDouble(json['stockQuantity']) ??
          0,
      isTaxable: json['is_taxable'] != false && json['isTaxable'] != false,
      taxRate: _asDouble(json['tax_rate']) ?? _asDouble(json['taxRate']),
      imageUrl: imageUrl,
      units: units,
    );
  }
}

String? _nonEmpty(Object? value) {
  if (value == null) return null;
  final s = value.toString().trim();
  return s.isEmpty ? null : s;
}

int? _asInt(Object? value) {
  if (value == null) return null;
  if (value is int) return value;
  if (value is num) return value.toInt();
  return int.tryParse(value.toString());
}

double? _asDouble(Object? value) {
  if (value == null) return null;
  if (value is double) return value;
  if (value is num) return value.toDouble();
  return double.tryParse(value.toString());
}
