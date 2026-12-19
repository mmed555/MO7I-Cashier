import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';
import 'sales_invoice.dart';

class SalesInvoicesResult {
  const SalesInvoicesResult({
    required this.invoices,
    required this.total,
  });

  final List<SalesInvoice> invoices;
  final int total;
}

/// Sales invoice reads used by merchant admin screens.
abstract class SalesInvoicesApi {
  Future<SalesInvoicesResult> list({String? search, int perPage = 50});
  Future<SalesInvoice> getById(int id);
}

/// `GET /api/sales/invoices` and `GET /api/sales/invoices/{id}`.
class SalesInvoicesClient implements SalesInvoicesApi {
  SalesInvoicesClient({required this.http});

  SalesInvoicesClient.fromSession({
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
  Future<SalesInvoicesResult> list({
    String? search,
    int perPage = 50,
  }) async {
    final query = <String, String>{
      'per_page': '$perPage',
    };
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }

    final decoded = await http.getJson('/sales/invoices', query: query);
    final rows = unwrapObjectList(decoded);
    final invoices = rows.map(SalesInvoice.fromJson).toList();

    int total = invoices.length;
    if (decoded is Map) {
      final map = Map<String, dynamic>.from(decoded);
      final data = map['data'];
      if (data is Map) {
        total = asInt(data['total']) ?? invoices.length;
      }
    }

    return SalesInvoicesResult(invoices: invoices, total: total);
  }

  @override
  Future<SalesInvoice> getById(int id) async {
    final decoded = await http.getJson('/sales/invoices/$id');
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed sales invoice payload',
      );
    }
    return SalesInvoice.fromJson(map);
  }
}
