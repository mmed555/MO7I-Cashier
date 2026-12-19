import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

class DigitalServiceRecord {
  const DigitalServiceRecord({
    required this.id,
    required this.name,
    this.category,
    this.providerName,
    this.minAmount = 0,
    this.maxAmount = 0,
    this.active = true,
    this.walletName,
  });

  final int id;
  final String name;
  final String? category;
  final String? providerName;
  final double minAmount;
  final double maxAmount;
  final bool active;
  final String? walletName;

  factory DigitalServiceRecord.fromJson(Map<String, dynamic> json) {
    return DigitalServiceRecord(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'خدمة').toString(),
      category: json['category']?.toString(),
      providerName: json['provider_name']?.toString(),
      minAmount: asDouble(json['min_amount']) ?? 0,
      maxAmount: asDouble(json['max_amount']) ?? 0,
      active: asBool(json['is_active'], fallback: true),
      walletName: relationText(json['wallet']),
    );
  }
}

class DigitalTransactionRecord {
  const DigitalTransactionRecord({
    required this.id,
    required this.amount,
    this.identifier,
    this.status,
    this.serviceName,
    this.customerName,
  });

  final int id;
  final double amount;
  final String? identifier;
  final String? status;
  final String? serviceName;
  final String? customerName;

  factory DigitalTransactionRecord.fromJson(Map<String, dynamic> json) {
    return DigitalTransactionRecord(
      id: asInt(json['id']) ?? 0,
      amount: asDouble(json['amount']) ?? 0,
      identifier: (json['customer_identifier'] ?? json['reference'])?.toString(),
      status: json['status']?.toString(),
      serviceName: relationText(json['service']),
      customerName: json['customer_name']?.toString(),
    );
  }
}

abstract class DigitalServicesApi {
  Future<List<DigitalServiceRecord>> services({bool activeOnly = true});
  Future<List<DigitalTransactionRecord>> transactions();
  Future<DigitalTransactionRecord> execute({
    required int serviceId,
    required String customerIdentifier,
    required double amount,
    String? customerName,
  });
}

class DigitalServicesClient implements DigitalServicesApi {
  DigitalServicesClient({required this.http});

  DigitalServicesClient.fromSession({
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

  @override
  Future<List<DigitalServiceRecord>> services({bool activeOnly = true}) async {
    final decoded = await http.getJson(
      '/digital-services',
      query: {if (activeOnly) 'active_only': '1'},
    );
    return unwrapObjectList(decoded).map(DigitalServiceRecord.fromJson).toList();
  }

  @override
  Future<List<DigitalTransactionRecord>> transactions() async {
    final decoded = await http.getJson('/digital-services/transactions');
    return unwrapObjectList(decoded)
        .map(DigitalTransactionRecord.fromJson)
        .toList();
  }

  @override
  Future<DigitalTransactionRecord> execute({
    required int serviceId,
    required String customerIdentifier,
    required double amount,
    String? customerName,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/digital-services/transactions/execute',
      jsonBody: {
        'service_id': serviceId,
        'customer_identifier': customerIdentifier.trim(),
        'amount': amount,
        if (customerName != null && customerName.trim().isNotEmpty)
          'customer_name': customerName.trim(),
      },
    );
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(statusCode: 500, message: 'Malformed digital transaction');
    }
    return DigitalTransactionRecord.fromJson(map);
  }
}
