import '../json_helpers.dart';

/// Warehouse row from `GET /api/inventory/warehouses`.
class CatalogWarehouse {
  const CatalogWarehouse({
    required this.id,
    required this.name,
    this.code,
    this.address,
    this.phone,
    this.status = 'active',
    this.inventoryCount = 0,
    this.totalStock = 0,
    this.notes,
  });

  final int id;
  final String name;
  final String? code;
  final String? address;
  final String? phone;
  final String status;
  final int inventoryCount;
  final double totalStock;
  final String? notes;

  bool get isActive => status == 'active';

  factory CatalogWarehouse.fromJson(Map<String, dynamic> json) {
    return CatalogWarehouse(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'مخزن').toString(),
      code: json['code']?.toString(),
      address: json['address']?.toString(),
      phone: json['phone']?.toString(),
      status: (json['status'] ?? 'active').toString(),
      inventoryCount: asInt(json['inventory_count']) ??
          asInt(json['inventoryCount']) ??
          0,
      totalStock: asDouble(json['total_stock']) ??
          asDouble(json['totalStock']) ??
          0,
      notes: json['notes']?.toString(),
    );
  }
}
