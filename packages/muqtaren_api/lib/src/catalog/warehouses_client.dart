import 'muqtaren_http.dart';
import 'warehouse.dart';
import '../json_helpers.dart';

class CatalogWarehousesResult {
  const CatalogWarehousesResult({
    required this.warehouses,
    required this.total,
  });

  final List<CatalogWarehouse> warehouses;
  final int total;
}

/// Warehouse inventory reads used by merchant admin screens.
abstract class CatalogWarehousesApi {
  Future<CatalogWarehousesResult> list({String? search});
}

/// `GET /api/inventory/warehouses` (store_manager Sanctum route).
class CatalogWarehousesClient implements CatalogWarehousesApi {
  CatalogWarehousesClient({required this.http});

  CatalogWarehousesClient.fromSession({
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
  Future<CatalogWarehousesResult> list({String? search}) async {
    final query = <String, String>{};
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }

    final decoded = await http.getJson(
      '/inventory/warehouses',
      query: query.isEmpty ? null : query,
    );

    final rows = <Map<String, dynamic>>[];
    if (decoded is Map) {
      final data = decoded['data'];
      if (data is List) {
        for (final item in data) {
          if (item is Map<String, dynamic>) {
            rows.add(item);
          } else if (item is Map) {
            rows.add(Map<String, dynamic>.from(item));
          }
        }
      }
    } else if (decoded is List) {
      rows.addAll(unwrapObjectList(decoded));
    }

    final warehouses = rows.map(CatalogWarehouse.fromJson).toList();
    return CatalogWarehousesResult(
      warehouses: warehouses,
      total: warehouses.length,
    );
  }
}
