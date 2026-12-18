import '../catalog/mo7i_http.dart';
import '../json_helpers.dart';
import 'customer.dart';

class CustomersResult {
  const CustomersResult({
    required this.customers,
    required this.total,
    this.kpis,
  });

  final List<Customer> customers;
  final int total;
  final CustomerKpis? kpis;
}

/// Customer directory reads used by merchant admin screens.
abstract class CustomersApi {
  Future<CustomersResult> list({String? search, int perPage = 50});
  Future<Customer> getById(int id);
}

/// `GET /api/customers` and `GET /api/customers/{id}`.
class CustomersClient implements CustomersApi {
  CustomersClient({required this.http});

  CustomersClient.fromSession({
    required String baseUrl,
    required String token,
    required int tenantId,
    Duration timeout = const Duration(seconds: 12),
  }) : http = Mo7iHttpClient(
          baseUrl: baseUrl,
          token: token,
          tenantId: tenantId,
          timeout: timeout,
        );

  final Mo7iHttpClient http;

  @override
  Future<CustomersResult> list({
    String? search,
    int perPage = 50,
  }) async {
    final query = <String, String>{
      'per_page': '$perPage',
    };
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }

    final decoded = await http.getJson('/customers', query: query);
    final rows = unwrapObjectList(decoded);
    final customers = rows.map(Customer.fromJson).toList();

    int total = customers.length;
    CustomerKpis? kpis;
    if (decoded is Map) {
      final map = Map<String, dynamic>.from(decoded);
      final data = map['data'];
      if (data is Map) {
        total = asInt(data['total']) ?? customers.length;
      }
      final rawKpis = map['kpis'];
      if (rawKpis is Map<String, dynamic>) {
        kpis = CustomerKpis.fromJson(rawKpis);
      } else if (rawKpis is Map) {
        kpis = CustomerKpis.fromJson(Map<String, dynamic>.from(rawKpis));
      }
    }

    return CustomersResult(customers: customers, total: total, kpis: kpis);
  }

  @override
  Future<Customer> getById(int id) async {
    final decoded = await http.getJson('/customers/$id');
    final map = unwrapObject(decoded);
    if (map == null) {
      throw Mo7iApiException(
        statusCode: 500,
        message: 'Malformed customer payload',
      );
    }
    return Customer.fromJson(map);
  }
}
