import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';
import 'employee.dart';

class EmployeesResult {
  const EmployeesResult({
    required this.employees,
    required this.total,
  });

  final List<Employee> employees;
  final int total;
}

/// Employee directory reads used by merchant admin screens.
abstract class EmployeesApi {
  Future<EmployeesResult> list({String? search, int perPage = 50});
  Future<Employee> getById(int id);
}

/// `GET /api/employees` and `GET /api/employees/{id}`.
class EmployeesClient implements EmployeesApi {
  EmployeesClient({required this.http});

  EmployeesClient.fromSession({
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
  Future<EmployeesResult> list({
    String? search,
    int perPage = 50,
  }) async {
    final query = <String, String>{
      'per_page': '$perPage',
    };
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }

    final decoded = await http.getJson('/employees', query: query);
    final employees = unwrapObjectList(decoded).map(Employee.fromJson).toList();

    int total = employees.length;
    if (decoded is Map) {
      final map = Map<String, dynamic>.from(decoded);
      final data = map['data'];
      if (data is Map) {
        total = asInt(data['total']) ?? employees.length;
      }
    }

    return EmployeesResult(employees: employees, total: total);
  }

  @override
  Future<Employee> getById(int id) async {
    final decoded = await http.getJson('/employees/$id');
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed employee payload',
      );
    }
    return Employee.fromJson(map);
  }
}
