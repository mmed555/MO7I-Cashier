import '../catalog/muqtaren_http.dart';
import '../catalog/warehouse.dart';
import '../json_helpers.dart';
import 'inventory_models.dart';

class WarehouseDraft {
  const WarehouseDraft({
    required this.name,
    this.code,
    this.address,
    this.phone,
    this.status,
    this.notes,
  });

  final String name;
  final String? code;
  final String? address;
  final String? phone;
  final String? status;
  final String? notes;

  Map<String, dynamic> toJson() {
    final map = <String, dynamic>{'name': name.trim()};
    void put(String key, String? value) {
      final trimmed = value?.trim();
      if (trimmed == null || trimmed.isEmpty) return;
      map[key] = trimmed;
    }

    put('code', code);
    put('address', address);
    put('phone', phone);
    put('status', status);
    put('notes', notes);
    return map;
  }
}

class CountedAuditLine {
  const CountedAuditLine({required this.productId, required this.countedQuantity});

  final int productId;
  final double countedQuantity;

  Map<String, dynamic> toJson() => {
        'product_id': productId,
        'counted_quantity': countedQuantity,
      };
}

/// Inventory writes and operational reads beyond the warehouse list.
abstract class InventoryApi {
  Future<CatalogWarehouse> createWarehouse(WarehouseDraft draft);
  Future<List<WarehouseStockLine>> warehouseStock(int warehouseId);
  Future<void> adjustStock({
    required int warehouseId,
    required int productId,
    required String type,
    required double quantity,
    String? notes,
  });
  Future<LowStockReport> lowStock();
  Future<WasteStats> wasteStats();
  Future<List<StockMovement>> transactions();
  Future<List<StockTransfer>> transfers({String? status});
  Future<StockTransfer> createTransfer({
    required int fromWarehouseId,
    required int toWarehouseId,
    required int productId,
    required double quantity,
    String? notes,
  });
  Future<StockTransfer> approveTransfer(int id);
  Future<StockTransfer> receiveTransfer(int id);
  Future<StockTransfer> rejectTransfer(int id, {String? reason});
  Future<List<StockAuditRecord>> audits();
  Future<StockAuditRecord> startAudit({
    required int warehouseId,
    String type = 'guided',
    String? notes,
  });
  Future<StockAuditRecord> getAudit(int id);
  Future<StockAuditRecord> updateAuditItems(int id, List<CountedAuditLine> items);
  Future<StockAuditRecord> completeAudit(int id);
  Future<List<WasteRecord>> waste({String? reason});
  Future<WasteRecord> createWaste({
    required int warehouseId,
    required int productId,
    required double quantity,
    required String reason,
    String? notes,
  });
  Future<WasteRecord> updateWasteStatus(int id, String disposalStatus);
}

class InventoryClient implements InventoryApi {
  InventoryClient({required this.http});

  InventoryClient.fromSession({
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

  Map<String, dynamic> _object(Object? decoded, String label) {
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(statusCode: 500, message: 'Malformed $label payload');
    }
    return map;
  }

  @override
  Future<CatalogWarehouse> createWarehouse(WarehouseDraft draft) async {
    final decoded = await http.sendJson(
      'POST',
      '/inventory/warehouses',
      jsonBody: draft.toJson(),
    );
    return CatalogWarehouse.fromJson(_object(decoded, 'warehouse'));
  }

  @override
  Future<List<WarehouseStockLine>> warehouseStock(int warehouseId) async {
    final decoded = await http.getJson('/inventory/warehouses/$warehouseId/stock');
    return unwrapObjectList(decoded).map(WarehouseStockLine.fromJson).toList();
  }

  @override
  Future<void> adjustStock({
    required int warehouseId,
    required int productId,
    required String type,
    required double quantity,
    String? notes,
  }) async {
    await http.sendJson('POST', '/inventory/adjust', jsonBody: {
      'warehouse_id': warehouseId,
      'product_id': productId,
      'type': type,
      'quantity': quantity,
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
    });
  }

  @override
  Future<LowStockReport> lowStock() async {
    final decoded = await http.getJson('/inventory/alerts/low-stock');
    final alerts = unwrapObjectList(decoded).map(LowStockAlert.fromJson).toList();
    var total = alerts.length;
    var critical = alerts.where((alert) => alert.urgency == 'critical').length;
    if (decoded is Map) {
      final summary = asMap(decoded['summary']);
      if (summary != null) {
        total = asInt(summary['total_alerts']) ?? total;
        critical = asInt(summary['critical_count']) ?? critical;
      }
    }
    return LowStockReport(alerts: alerts, totalAlerts: total, criticalCount: critical);
  }

  @override
  Future<WasteStats> wasteStats() async {
    final decoded = await http.getJson('/inventory/waste/stats');
    final map = unwrapObject(decoded);
    if (map == null) return WasteStats.empty;
    return WasteStats.fromJson(map);
  }

  @override
  Future<List<StockMovement>> transactions() async {
    final decoded = await http.getJson('/inventory/transactions');
    return unwrapObjectList(decoded).map(StockMovement.fromJson).toList();
  }

  @override
  Future<List<StockTransfer>> transfers({String? status}) async {
    final query = <String, String>{};
    if (status != null && status.isNotEmpty && status != 'all') {
      query['status'] = status;
    }
    final decoded = await http.getJson(
      '/inventory/transfers',
      query: query.isEmpty ? null : query,
    );
    return unwrapObjectList(decoded).map(StockTransfer.fromJson).toList();
  }

  @override
  Future<StockTransfer> createTransfer({
    required int fromWarehouseId,
    required int toWarehouseId,
    required int productId,
    required double quantity,
    String? notes,
  }) async {
    final decoded = await http.sendJson('POST', '/inventory/transfers', jsonBody: {
      'from_warehouse_id': fromWarehouseId,
      'to_warehouse_id': toWarehouseId,
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      'items': [
        {'product_id': productId, 'quantity': quantity},
      ],
    });
    return StockTransfer.fromJson(_object(decoded, 'transfer'));
  }

  Future<StockTransfer> _transferAction(String path, {Object? jsonBody}) async {
    final decoded = await http.sendJson('POST', path, jsonBody: jsonBody ?? <String, dynamic>{});
    return StockTransfer.fromJson(_object(decoded, 'transfer'));
  }

  @override
  Future<StockTransfer> approveTransfer(int id) {
    return _transferAction('/inventory/transfers/$id/approve');
  }

  @override
  Future<StockTransfer> receiveTransfer(int id) {
    return _transferAction('/inventory/transfers/$id/receive');
  }

  @override
  Future<StockTransfer> rejectTransfer(int id, {String? reason}) {
    return _transferAction(
      '/inventory/transfers/$id/reject',
      jsonBody: {
        if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
      },
    );
  }

  @override
  Future<List<StockAuditRecord>> audits() async {
    final decoded = await http.getJson('/inventory/audits');
    return unwrapObjectList(decoded).map(StockAuditRecord.fromJson).toList();
  }

  @override
  Future<StockAuditRecord> startAudit({
    required int warehouseId,
    String type = 'guided',
    String? notes,
  }) async {
    final decoded = await http.sendJson('POST', '/inventory/audits', jsonBody: {
      'warehouse_id': warehouseId,
      'type': type,
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
    });
    return StockAuditRecord.fromJson(_object(decoded, 'audit'));
  }

  @override
  Future<StockAuditRecord> getAudit(int id) async {
    final decoded = await http.getJson('/inventory/audits/$id');
    return StockAuditRecord.fromJson(_object(decoded, 'audit'));
  }

  @override
  Future<StockAuditRecord> updateAuditItems(int id, List<CountedAuditLine> items) async {
    final decoded = await http.sendJson('POST', '/inventory/audits/$id/items', jsonBody: {
      'items': items.map((item) => item.toJson()).toList(),
    });
    return StockAuditRecord.fromJson(_object(decoded, 'audit'));
  }

  @override
  Future<StockAuditRecord> completeAudit(int id) async {
    final decoded = await http.sendJson('POST', '/inventory/audits/$id/complete', jsonBody: {});
    return StockAuditRecord.fromJson(_object(decoded, 'audit'));
  }

  @override
  Future<List<WasteRecord>> waste({String? reason}) async {
    final query = <String, String>{};
    if (reason != null && reason.isNotEmpty && reason != 'all') {
      query['reason'] = reason;
    }
    final decoded = await http.getJson(
      '/inventory/waste',
      query: query.isEmpty ? null : query,
    );
    return unwrapObjectList(decoded).map(WasteRecord.fromJson).toList();
  }

  @override
  Future<WasteRecord> createWaste({
    required int warehouseId,
    required int productId,
    required double quantity,
    required String reason,
    String? notes,
  }) async {
    final decoded = await http.sendJson('POST', '/inventory/waste', jsonBody: {
      'warehouse_id': warehouseId,
      'product_id': productId,
      'quantity': quantity,
      'reason': reason,
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
    });
    return WasteRecord.fromJson(_object(decoded, 'waste'));
  }

  @override
  Future<WasteRecord> updateWasteStatus(int id, String disposalStatus) async {
    final decoded = await http.sendJson(
      'PUT',
      '/inventory/waste/$id/status',
      jsonBody: {'disposal_status': disposalStatus},
    );
    return WasteRecord.fromJson(_object(decoded, 'waste'));
  }
}
