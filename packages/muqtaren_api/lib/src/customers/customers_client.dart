import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';
import 'customer.dart';
import 'customer_depth.dart';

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

/// Writes and ledgers on the existing customer routes.
abstract class CustomersLedgerApi {
  Future<Customer> create(CustomerDraft draft);
  Future<Customer> update(int id, CustomerDraft draft);
  Future<CustomerStatement> statement(int id);
  Future<CustomerCollectionResult> collect(
    int id, {
    required double amount,
    String paymentMethod = 'cash',
    String? notes,
  });
  Future<Customer> postpone(
    int id, {
    required String postponedTo,
    required String reason,
  });
  Future<CustomerDues> monthlyPayments();
  Future<CustomerDormant> dormant({int days = 30});
}

/// `GET /api/customers` and `GET /api/customers/{id}`.
class CustomersClient implements CustomersApi, CustomersLedgerApi {
  CustomersClient({required this.http});

  CustomersClient.fromSession({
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
  Future<CustomersResult> list({String? search, int perPage = 50}) async {
    final query = <String, String>{'per_page': '$perPage'};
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
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed customer payload',
      );
    }
    return Customer.fromJson(map);
  }

  @override
  Future<Customer> create(CustomerDraft draft) async {
    final decoded = await http.sendJson(
      'POST',
      '/customers',
      jsonBody: draft.toCreateJson(),
    );
    return _customerOrThrow(decoded, 'Malformed customer payload');
  }

  @override
  Future<Customer> update(int id, CustomerDraft draft) async {
    final decoded = await http.sendJson(
      'PUT',
      '/customers/$id',
      jsonBody: draft.toUpdateJson(),
    );
    return _customerOrThrow(decoded, 'Malformed customer payload');
  }

  @override
  Future<CustomerStatement> statement(int id) async {
    final decoded = await http.getJson('/customers/$id/statement');
    return CustomerStatement.fromJson(jsonMap(decoded));
  }

  @override
  Future<CustomerCollectionResult> collect(
    int id, {
    required double amount,
    String paymentMethod = 'cash',
    String? notes,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/customers/$id/collect',
      jsonBody: {
        'amount': amount,
        'payment_method': paymentMethod,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      },
    );
    final root = jsonMap(decoded);
    final data = jsonMap(root['data']);
    return CustomerCollectionResult(
      newBalance: asDouble(data['new_balance']) ?? 0,
      message: root['message']?.toString(),
    );
  }

  @override
  Future<Customer> postpone(
    int id, {
    required String postponedTo,
    required String reason,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/customers/$id/postpone',
      jsonBody: {'postponed_to': postponedTo, 'reason': reason},
    );
    return _customerOrThrow(decoded, 'Malformed customer payload');
  }

  @override
  Future<CustomerDues> monthlyPayments() async {
    final decoded = await http.getJson('/customers/payments/monthly');
    final data = jsonMap(jsonMap(decoded)['data']);
    final totals = jsonMap(data['totals']);
    return CustomerDues(
      todayDay: asInt(data['today_day']) ?? 0,
      todayDate: (data['today_date'] ?? '').toString(),
      dueToday: customersFrom(data['due_today']),
      overdue: customersFrom(data['overdue']),
      dueTodayAmount: asDouble(totals['due_today_amount']) ?? 0,
      overdueAmount: asDouble(totals['overdue_amount']) ?? 0,
      allMonthlyAmount: asDouble(totals['all_monthly_amount']) ?? 0,
    );
  }

  @override
  Future<CustomerDormant> dormant({int days = 30}) async {
    final decoded = await http.getJson(
      '/customers/analytics/dormant',
      query: {'days': '$days'},
    );
    final root = jsonMap(decoded);
    final customers = customersFrom(root['data']);
    return CustomerDormant(
      days: asInt(root['days']) ?? days,
      count: asInt(root['count']) ?? customers.length,
      customers: customers,
    );
  }

  Customer _customerOrThrow(Object? decoded, String message) {
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(statusCode: 500, message: message);
    }
    return Customer.fromJson(map);
  }
}
