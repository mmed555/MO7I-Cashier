import '../json_helpers.dart';

Map<String, dynamic>? asMap(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return Map<String, dynamic>.from(value);
  return null;
}

String nestedName(Object? value, String fallback) {
  final map = asMap(value);
  final name = map?['name']?.toString();
  if (name != null && name.isNotEmpty) return name;
  return fallback;
}

/// Ledger row from product movements or `GET /api/inventory/transactions`.
class StockMovement {
  const StockMovement({
    required this.id,
    required this.type,
    required this.quantity,
    this.balanceAfter,
    this.notes,
    this.warehouseName,
    this.productName,
    this.referenceType,
    this.createdAt,
  });

  final int id;
  final String type;
  final double quantity;
  final double? balanceAfter;
  final String? notes;
  final String? warehouseName;
  final String? productName;
  final String? referenceType;
  final String? createdAt;

  factory StockMovement.fromJson(Map<String, dynamic> json) {
    return StockMovement(
      id: asInt(json['id']) ?? 0,
      type: (json['type'] ?? '').toString(),
      quantity: asDouble(json['quantity']) ?? 0,
      balanceAfter: asDouble(json['balance_after']) ?? asDouble(json['balanceAfter']),
      notes: json['notes']?.toString(),
      warehouseName: asMap(json['warehouse'])?['name']?.toString(),
      productName: asMap(json['product'])?['name']?.toString(),
      referenceType: json['reference_type']?.toString() ?? json['referenceType']?.toString(),
      createdAt: json['created_at']?.toString() ?? json['createdAt']?.toString(),
    );
  }
}

class WarehouseStockLine {
  const WarehouseStockLine({
    required this.id,
    required this.productId,
    required this.productName,
    required this.quantity,
    this.barcode = '',
    this.reserved = 0,
  });

  final int id;
  final int productId;
  final String productName;
  final String barcode;
  final double quantity;
  final double reserved;

  double get available => quantity - reserved;

  factory WarehouseStockLine.fromJson(Map<String, dynamic> json) {
    final product = asMap(json['product']);
    return WarehouseStockLine(
      id: asInt(json['id']) ?? 0,
      productId: asInt(json['product_id']) ?? asInt(product?['id']) ?? 0,
      productName: (product?['name'] ?? json['product_name'] ?? 'صنف').toString(),
      barcode: (product?['barcode'] ?? json['barcode'] ?? '').toString(),
      quantity: asDouble(json['quantity']) ?? 0,
      reserved: asDouble(json['reserved_quantity']) ?? asDouble(json['reserved']) ?? 0,
    );
  }
}

class LowStockAlert {
  const LowStockAlert({
    required this.productName,
    required this.warehouseName,
    required this.currentStock,
    required this.minStockLevel,
    required this.shortageQuantity,
    required this.urgency,
  });

  final String productName;
  final String warehouseName;
  final double currentStock;
  final double minStockLevel;
  final double shortageQuantity;
  final String urgency;

  factory LowStockAlert.fromJson(Map<String, dynamic> json) {
    return LowStockAlert(
      productName: nestedName(json['product'], 'صنف'),
      warehouseName: nestedName(json['warehouse'], 'مخزن'),
      currentStock: asDouble(json['current_stock']) ?? asDouble(json['currentStock']) ?? 0,
      minStockLevel: asDouble(json['min_stock_level']) ?? asDouble(json['minStockLevel']) ?? 0,
      shortageQuantity:
          asDouble(json['shortage_quantity']) ?? asDouble(json['shortageQuantity']) ?? 0,
      urgency: (json['reorder_urgency'] ?? json['urgency'] ?? 'medium').toString(),
    );
  }
}

class LowStockReport {
  const LowStockReport({
    required this.alerts,
    required this.totalAlerts,
    required this.criticalCount,
  });

  final List<LowStockAlert> alerts;
  final int totalAlerts;
  final int criticalCount;
}

class WasteStats {
  const WasteStats({
    required this.totalRecords,
    required this.totalLoss,
    required this.totalUnits,
  });

  final int totalRecords;
  final double totalLoss;
  final double totalUnits;

  factory WasteStats.fromJson(Map<String, dynamic> json) {
    return WasteStats(
      totalRecords: asInt(json['total_records']) ?? asInt(json['totalRecords']) ?? 0,
      totalLoss: asDouble(json['total_financial_loss']) ?? asDouble(json['totalLoss']) ?? 0,
      totalUnits: asDouble(json['total_units_lost']) ?? asDouble(json['totalUnits']) ?? 0,
    );
  }

  static const empty = WasteStats(totalRecords: 0, totalLoss: 0, totalUnits: 0);
}

class StockTransferItem {
  const StockTransferItem({
    required this.id,
    required this.productId,
    required this.productName,
    required this.quantity,
    this.receivedQuantity,
  });

  final int id;
  final int productId;
  final String productName;
  final double quantity;
  final double? receivedQuantity;

  factory StockTransferItem.fromJson(Map<String, dynamic> json) {
    return StockTransferItem(
      id: asInt(json['id']) ?? 0,
      productId: asInt(json['product_id']) ?? asInt(asMap(json['product'])?['id']) ?? 0,
      productName: nestedName(json['product'], 'صنف'),
      quantity: asDouble(json['quantity']) ?? 0,
      receivedQuantity: asDouble(json['received_quantity']) ?? asDouble(json['receivedQuantity']),
    );
  }
}

class StockTransfer {
  const StockTransfer({
    required this.id,
    required this.number,
    required this.status,
    required this.fromWarehouseId,
    required this.toWarehouseId,
    required this.fromName,
    required this.toName,
    required this.items,
    this.notes,
  });

  final int id;
  final String number;
  final String status;
  final int fromWarehouseId;
  final int toWarehouseId;
  final String fromName;
  final String toName;
  final String? notes;
  final List<StockTransferItem> items;

  factory StockTransfer.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    final items = <StockTransferItem>[];
    if (rawItems is List) {
      for (final item in rawItems) {
        final map = asMap(item);
        if (map != null) items.add(StockTransferItem.fromJson(map));
      }
    }
    final from = asMap(json['from_warehouse']) ?? asMap(json['fromWarehouse']);
    final to = asMap(json['to_warehouse']) ?? asMap(json['toWarehouse']);
    return StockTransfer(
      id: asInt(json['id']) ?? 0,
      number: (json['transfer_number'] ?? json['number'] ?? '#${json['id']}').toString(),
      status: (json['status'] ?? 'pending').toString(),
      fromWarehouseId: asInt(json['from_warehouse_id']) ?? asInt(from?['id']) ?? 0,
      toWarehouseId: asInt(json['to_warehouse_id']) ?? asInt(to?['id']) ?? 0,
      fromName: (from?['name'] ?? 'المصدر').toString(),
      toName: (to?['name'] ?? 'الوجهة').toString(),
      notes: json['notes']?.toString(),
      items: items,
    );
  }
}

class StockAuditLine {
  const StockAuditLine({
    required this.productId,
    required this.productName,
    required this.systemQuantity,
    required this.countedQuantity,
    required this.variance,
  });

  final int productId;
  final String productName;
  final double systemQuantity;
  final double countedQuantity;
  final double variance;

  factory StockAuditLine.fromJson(Map<String, dynamic> json) {
    return StockAuditLine(
      productId: asInt(json['product_id']) ?? asInt(asMap(json['product'])?['id']) ?? 0,
      productName: nestedName(json['product'], 'صنف'),
      systemQuantity: asDouble(json['system_quantity']) ?? 0,
      countedQuantity: asDouble(json['counted_quantity']) ?? 0,
      variance: asDouble(json['variance']) ?? 0,
    );
  }
}

class StockAuditRecord {
  const StockAuditRecord({
    required this.id,
    required this.number,
    required this.status,
    required this.type,
    required this.warehouseId,
    required this.warehouseName,
    required this.countedItems,
    required this.totalVariance,
    required this.items,
    this.notes,
  });

  final int id;
  final String number;
  final String status;
  final String type;
  final int warehouseId;
  final String warehouseName;
  final int countedItems;
  final double totalVariance;
  final String? notes;
  final List<StockAuditLine> items;

  bool get isCompleted => status == 'completed';

  factory StockAuditRecord.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    final items = <StockAuditLine>[];
    if (rawItems is List) {
      for (final item in rawItems) {
        final map = asMap(item);
        if (map != null) items.add(StockAuditLine.fromJson(map));
      }
    }
    final warehouse = asMap(json['warehouse']);
    return StockAuditRecord(
      id: asInt(json['id']) ?? 0,
      number: (json['audit_number'] ?? json['number'] ?? '#${json['id']}').toString(),
      status: (json['status'] ?? 'in_progress').toString(),
      type: (json['type'] ?? 'guided').toString(),
      warehouseId: asInt(json['warehouse_id']) ?? asInt(warehouse?['id']) ?? 0,
      warehouseName: (warehouse?['name'] ?? 'مخزن').toString(),
      countedItems: asInt(json['counted_items']) ?? items.length,
      totalVariance: asDouble(json['total_variance']) ?? 0,
      notes: json['notes']?.toString(),
      items: items,
    );
  }
}

class WasteRecord {
  const WasteRecord({
    required this.id,
    required this.trackingNumber,
    required this.productId,
    required this.productName,
    required this.warehouseId,
    required this.warehouseName,
    required this.quantity,
    required this.totalCost,
    required this.reason,
    required this.disposalStatus,
    this.notes,
  });

  final int id;
  final String trackingNumber;
  final int productId;
  final String productName;
  final int warehouseId;
  final String warehouseName;
  final double quantity;
  final double totalCost;
  final String reason;
  final String disposalStatus;
  final String? notes;

  factory WasteRecord.fromJson(Map<String, dynamic> json) {
    final product = asMap(json['product']);
    final warehouse = asMap(json['warehouse']);
    return WasteRecord(
      id: asInt(json['id']) ?? 0,
      trackingNumber: (json['tracking_number'] ?? '').toString(),
      productId: asInt(json['product_id']) ?? asInt(product?['id']) ?? 0,
      productName: (product?['name'] ?? 'صنف').toString(),
      warehouseId: asInt(json['warehouse_id']) ?? asInt(warehouse?['id']) ?? 0,
      warehouseName: (warehouse?['name'] ?? 'مخزن').toString(),
      quantity: asDouble(json['quantity']) ?? 0,
      totalCost: asDouble(json['total_cost']) ?? 0,
      reason: (json['reason'] ?? 'other').toString(),
      disposalStatus: (json['disposal_status'] ?? 'pending').toString(),
      notes: json['notes']?.toString(),
    );
  }
}
