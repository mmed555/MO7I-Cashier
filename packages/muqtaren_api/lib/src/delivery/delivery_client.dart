import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

class DeliveryStats {
  const DeliveryStats({
    this.pendingOrders = 0,
    this.dispatchedOrders = 0,
    this.inTransitOrders = 0,
    this.deliveredToday = 0,
    this.availableAgents = 0,
    this.cashInCustody = 0,
    this.settledToday = 0,
  });

  final int pendingOrders;
  final int dispatchedOrders;
  final int inTransitOrders;
  final int deliveredToday;
  final int availableAgents;
  final double cashInCustody;
  final double settledToday;

  factory DeliveryStats.fromJson(Map<String, dynamic> json) {
    return DeliveryStats(
      pendingOrders: asInt(json['pending_orders']) ?? 0,
      dispatchedOrders: asInt(json['dispatched_orders']) ?? 0,
      inTransitOrders: asInt(json['in_transit_orders']) ?? 0,
      deliveredToday: asInt(json['delivered_today']) ?? 0,
      availableAgents: asInt(json['available_agents']) ?? 0,
      cashInCustody: asDouble(json['total_cash_in_custody']) ?? 0,
      settledToday: asDouble(json['total_settled_today']) ?? 0,
    );
  }
}

class DeliveryAgentRecord {
  const DeliveryAgentRecord({
    required this.id,
    required this.name,
    required this.phone,
    this.vehicleType = 'motorcycle',
    this.status = 'available',
    this.cashBalance = 0,
    this.plateNumber,
  });

  final int id;
  final String name;
  final String phone;
  final String vehicleType;
  final String status;
  final double cashBalance;
  final String? plateNumber;

  factory DeliveryAgentRecord.fromJson(Map<String, dynamic> json) {
    return DeliveryAgentRecord(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'مندوب').toString(),
      phone: (json['phone'] ?? '').toString(),
      vehicleType: (json['vehicle_type'] ?? 'motorcycle').toString(),
      status: (json['status'] ?? 'available').toString(),
      cashBalance: asDouble(json['current_cash_balance']) ?? 0,
      plateNumber: json['plate_number']?.toString(),
    );
  }
}

class DeliveryOrderRecord {
  const DeliveryOrderRecord({
    required this.id,
    required this.number,
    required this.status,
    this.customerName,
    this.customerPhone,
    this.agentName,
    this.agentId,
    this.totalToCollect = 0,
    this.invoiceNo,
  });

  final int id;
  final String number;
  final String status;
  final String? customerName;
  final String? customerPhone;
  final String? agentName;
  final int? agentId;
  final double totalToCollect;
  final String? invoiceNo;

  factory DeliveryOrderRecord.fromJson(Map<String, dynamic> json) {
    final invoice = json['invoice'];
    return DeliveryOrderRecord(
      id: asInt(json['id']) ?? 0,
      number: (json['delivery_order_number'] ?? json['id'] ?? '').toString(),
      status: (json['status'] ?? 'pending').toString(),
      customerName: json['customer_name']?.toString(),
      customerPhone: json['customer_phone']?.toString(),
      agentName: relationText(json['agent'], fallback: ''),
      agentId: asInt(json['delivery_agent_id']),
      totalToCollect: asDouble(json['total_to_collect']) ?? 0,
      invoiceNo: invoice is Map ? invoice['invoice_no']?.toString() : null,
    );
  }
}

class CourierSettlementRecord {
  const CourierSettlementRecord({
    required this.id,
    required this.number,
    required this.amount,
    this.agentName,
    this.date,
  });

  final int id;
  final String number;
  final double amount;
  final String? agentName;
  final String? date;

  factory CourierSettlementRecord.fromJson(Map<String, dynamic> json) {
    return CourierSettlementRecord(
      id: asInt(json['id']) ?? 0,
      number: (json['settlement_number'] ?? json['id'] ?? '').toString(),
      amount: asDouble(json['amount']) ?? 0,
      agentName: relationText(json['agent'], fallback: ''),
      date: json['settlement_date']?.toString(),
    );
  }
}

abstract class DeliveryApi {
  Future<DeliveryStats> stats();
  Future<List<DeliveryAgentRecord>> agents();
  Future<DeliveryAgentRecord> storeAgent({
    required String name,
    required String phone,
    required String vehicleType,
    String? plateNumber,
  });
  Future<List<DeliveryOrderRecord>> orders({String? status});
  Future<DeliveryOrderRecord> assignOrder(int orderId, int agentId);
  Future<DeliveryOrderRecord> updateOrderStatus(int orderId, String status);
  Future<List<CourierSettlementRecord>> settlements();
  Future<CourierSettlementRecord> settleCash({
    required int agentId,
    required int safeId,
    required double amount,
    String? notes,
  });
}

class DeliveryClient implements DeliveryApi {
  DeliveryClient({required this.http});

  DeliveryClient.fromSession({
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
  Future<DeliveryStats> stats() async {
    final decoded = await http.getJson('/delivery/stats');
    final map = await _object(decoded, 'Malformed delivery stats');
    return DeliveryStats.fromJson(map);
  }

  @override
  Future<List<DeliveryAgentRecord>> agents() async {
    final decoded = await http.getJson('/delivery/agents');
    return unwrapObjectList(decoded).map(DeliveryAgentRecord.fromJson).toList();
  }

  @override
  Future<DeliveryAgentRecord> storeAgent({
    required String name,
    required String phone,
    required String vehicleType,
    String? plateNumber,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/delivery/agents',
      jsonBody: {
        'name': name.trim(),
        'phone': phone.trim(),
        'vehicle_type': vehicleType,
        if (plateNumber != null && plateNumber.trim().isNotEmpty)
          'plate_number': plateNumber.trim(),
      },
    );
    final map = await _object(decoded, 'Malformed delivery agent');
    return DeliveryAgentRecord.fromJson(map);
  }

  @override
  Future<List<DeliveryOrderRecord>> orders({String? status}) async {
    final query = <String, String>{'per_page': '50'};
    if (status != null && status.isNotEmpty) query['status'] = status;
    final decoded = await http.getJson('/delivery/orders', query: query);
    return unwrapObjectList(decoded).map(DeliveryOrderRecord.fromJson).toList();
  }

  @override
  Future<DeliveryOrderRecord> assignOrder(int orderId, int agentId) async {
    final decoded = await http.sendJson(
      'POST',
      '/delivery/orders/$orderId/assign',
      jsonBody: {'delivery_agent_id': agentId},
    );
    final map = await _object(decoded, 'Malformed delivery assignment');
    return DeliveryOrderRecord.fromJson(map);
  }

  @override
  Future<DeliveryOrderRecord> updateOrderStatus(int orderId, String status) async {
    final decoded = await http.sendJson(
      'POST',
      '/delivery/orders/$orderId/status',
      jsonBody: {'status': status},
    );
    final map = await _object(decoded, 'Malformed delivery status');
    return DeliveryOrderRecord.fromJson(map);
  }

  @override
  Future<List<CourierSettlementRecord>> settlements() async {
    final decoded = await http.getJson('/delivery/settlements');
    return unwrapObjectList(decoded)
        .map(CourierSettlementRecord.fromJson)
        .toList();
  }

  @override
  Future<CourierSettlementRecord> settleCash({
    required int agentId,
    required int safeId,
    required double amount,
    String? notes,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/delivery/settlements',
      jsonBody: {
        'delivery_agent_id': agentId,
        'safe_id': safeId,
        'amount': amount,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      },
    );
    final map = await _object(decoded, 'Malformed settlement');
    return CourierSettlementRecord.fromJson(map);
  }
}
