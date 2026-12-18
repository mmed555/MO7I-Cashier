import '../catalog/mo7i_http.dart';
import '../json_helpers.dart';
import 'promotion.dart';

class PromotionsResult {
  const PromotionsResult({
    required this.promotions,
    required this.total,
  });

  final List<Promotion> promotions;
  final int total;
}

/// Promotion reads used by storefront-mode offers pane.
abstract class PromotionsApi {
  Future<PromotionsResult> list({String? search, int perPage = 50});
  Future<Promotion> getById(int id);
}

/// `GET /api/promotions` and `GET /api/promotions/{id}`.
class PromotionsClient implements PromotionsApi {
  PromotionsClient({required this.http});

  PromotionsClient.fromSession({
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
  Future<PromotionsResult> list({
    String? search,
    int perPage = 50,
  }) async {
    final query = <String, String>{
      'per_page': '$perPage',
    };
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }

    final decoded = await http.getJson('/promotions', query: query);
    final promotions =
        unwrapObjectList(decoded).map(Promotion.fromJson).toList();

    int total = promotions.length;
    if (decoded is Map) {
      final map = Map<String, dynamic>.from(decoded);
      final data = map['data'];
      if (data is Map) {
        total = asInt(data['total']) ?? promotions.length;
      }
    }

    return PromotionsResult(promotions: promotions, total: total);
  }

  @override
  Future<Promotion> getById(int id) async {
    final decoded = await http.getJson('/promotions/$id');
    final map = unwrapObject(decoded);
    if (map == null) {
      throw Mo7iApiException(
        statusCode: 500,
        message: 'Malformed promotion payload',
      );
    }
    return Promotion.fromJson(map);
  }
}
