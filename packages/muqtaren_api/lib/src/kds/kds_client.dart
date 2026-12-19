import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

class KitchenOrderItem {
  const KitchenOrderItem({
    required this.name,
    required this.quantity,
    this.status,
  });

  final String name;
  final double quantity;
  final String? status;

  factory KitchenOrderItem.fromJson(Map<String, dynamic> json) {
    return KitchenOrderItem(
      name: (json['item_name'] ?? json['name'] ?? 'صنف').toString(),
      quantity: asDouble(json['quantity']) ?? 0,
      status: json['status']?.toString(),
    );
  }
}

class KitchenOrderRecord {
  const KitchenOrderRecord({
    required this.id,
    required this.number,
    required this.status,
    this.tableNumber,
    this.priority = 'normal',
    this.items = const [],
  });

  final int id;
  final String number;
  final String status;
  final String? tableNumber;
  final String priority;
  final List<KitchenOrderItem> items;

  factory KitchenOrderRecord.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    final items = <KitchenOrderItem>[];
    if (rawItems is List) {
      for (final row in rawItems) {
        if (row is Map) {
          items.add(KitchenOrderItem.fromJson(Map<String, dynamic>.from(row)));
        }
      }
    }
    return KitchenOrderRecord(
      id: asInt(json['id']) ?? 0,
      number: (json['order_number'] ?? json['id'] ?? '').toString(),
      status: (json['status'] ?? 'pending').toString(),
      tableNumber: json['table_number']?.toString(),
      priority: (json['priority'] ?? 'normal').toString(),
      items: items,
    );
  }
}

class KdsStats {
  const KdsStats({
    this.active = 0,
    this.pending = 0,
    this.preparing = 0,
    this.ready = 0,
    this.delayed = 0,
  });

  final int active;
  final int pending;
  final int preparing;
  final int ready;
  final int delayed;

  factory KdsStats.fromJson(Map<String, dynamic> json) {
    return KdsStats(
      active: asInt(json['active_orders_count']) ?? 0,
      pending: asInt(json['pending_count']) ?? 0,
      preparing: asInt(json['preparing_count']) ?? 0,
      ready: asInt(json['ready_count']) ?? 0,
      delayed: asInt(json['delayed_count']) ?? 0,
    );
  }
}

abstract class KdsApi {
  Future<KdsStats> stats();
  Future<List<KitchenOrderRecord>> orders({String status = 'active'});
  Future<KitchenOrderRecord> bump(int id);
  Future<KitchenOrderRecord> recall(int id);
}

class KdsClient implements KdsApi {
  KdsClient({required this.http});

  KdsClient.fromSession({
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

  Future<Map<String, dynamic>> _object(Object? decoded, String message) async {
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(statusCode: 500, message: message);
    }
    return map;
  }

  @override
  Future<KdsStats> stats() async {
    final decoded = await http.getJson('/kds/stats');
    final map = await _object(decoded, 'Malformed KDS stats');
    return KdsStats.fromJson(map);
  }

  @override
  Future<List<KitchenOrderRecord>> orders({String status = 'active'}) async {
    final decoded = await http.getJson('/kds/orders', query: {'status': status});
    return unwrapObjectList(decoded).map(KitchenOrderRecord.fromJson).toList();
  }

  @override
  Future<KitchenOrderRecord> bump(int id) async {
    final decoded = await http.sendJson('POST', '/kds/orders/$id/bump');
    final map = await _object(decoded, 'Malformed KDS bump');
    return KitchenOrderRecord.fromJson(map);
  }

  @override
  Future<KitchenOrderRecord> recall(int id) async {
    final decoded = await http.sendJson('POST', '/kds/orders/$id/recall');
    final map = await _object(decoded, 'Malformed KDS recall');
    return KitchenOrderRecord.fromJson(map);
  }
}
