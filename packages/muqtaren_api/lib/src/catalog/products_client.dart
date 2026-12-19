import '../json_helpers.dart';
import 'muqtaren_http.dart';
import 'product.dart';

class CatalogProductsResult {
  const CatalogProductsResult({
    required this.products,
    required this.total,
  });

  final List<CatalogProduct> products;
  final int total;
}

/// Product catalog reads used by merchant admin screens.
abstract class CatalogProductsApi {
  Future<CatalogProductsResult> list({String? search, int perPage = 200});
  Future<CatalogProduct> getById(int id);
}

/// `GET /api/products` and `GET /api/products/{id}` with Sanctum + X-Tenant-ID.
class CatalogProductsClient implements CatalogProductsApi {
  CatalogProductsClient({required this.http});

  CatalogProductsClient.fromSession({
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
  Future<CatalogProductsResult> list({
    String? search,
    int perPage = 200,
  }) async {
    final query = <String, String>{
      'per_page': '$perPage',
    };
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }

    final decoded = await http.getJson('/products', query: query);
    final rows = unwrapObjectList(decoded);
    final products = rows.map(CatalogProduct.fromJson).toList();

    int total = products.length;
    if (decoded is Map) {
      final map = Map<String, dynamic>.from(decoded);
      final data = map['data'];
      if (data is Map) {
        total = asInt(data['total']) ?? products.length;
      }
    }

    return CatalogProductsResult(products: products, total: total);
  }

  @override
  Future<CatalogProduct> getById(int id) async {
    final decoded = await http.getJson('/products/$id');
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed product payload',
      );
    }
    return CatalogProduct.fromJson(map);
  }
}
