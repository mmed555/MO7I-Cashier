import '../catalog/muqtaren_http.dart';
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

/// Payload for `POST /api/promotions` and `PUT /api/promotions/{id}`.
class PromotionDraft {
  const PromotionDraft({
    required this.name,
    required this.type,
    this.rulesPayload = const {},
    this.minPurchaseAmount = 0,
    this.priority = 0,
    this.isActive = true,
    this.description,
    this.startDate,
    this.endDate,
  });

  final String name;
  final String type;
  final Map<String, dynamic> rulesPayload;
  final double minPurchaseAmount;
  final int priority;
  final bool isActive;
  final String? description;
  final String? startDate;
  final String? endDate;

  Map<String, dynamic> toJson() => {
        'name': name.trim(),
        'type': type,
        'rules_payload': rulesPayload,
        'min_purchase_amount': minPurchaseAmount,
        'priority': priority,
        'is_active': isActive,
        if (description != null && description!.trim().isNotEmpty)
          'description': description!.trim(),
        if (startDate != null && startDate!.trim().isNotEmpty)
          'start_date': startDate!.trim(),
        if (endDate != null && endDate!.trim().isNotEmpty)
          'end_date': endDate!.trim(),
      };
}

/// Cart line for `POST /api/promotions/evaluate`.
class PromotionCartLine {
  const PromotionCartLine({
    required this.productId,
    required this.quantity,
    required this.unitPrice,
  });

  final int productId;
  final double quantity;
  final double unitPrice;

  Map<String, dynamic> toJson() => {
        'product_id': productId,
        'quantity': quantity,
        'unit_price': unitPrice,
      };
}

/// Result of evaluating active promotions against a cart.
class PromotionEvaluation {
  const PromotionEvaluation({
    required this.cartSubtotal,
    required this.totalDiscount,
    required this.finalTotal,
    this.applied = const [],
  });

  final double cartSubtotal;
  final double totalDiscount;
  final double finalTotal;
  final List<Map<String, dynamic>> applied;

  factory PromotionEvaluation.fromJson(Map<String, dynamic> json) {
    final applied = <Map<String, dynamic>>[];
    final raw = json['applied_promotions'];
    if (raw is List) {
      for (final row in raw) {
        if (row is Map) applied.add(Map<String, dynamic>.from(row));
      }
    }
    return PromotionEvaluation(
      cartSubtotal: asDouble(json['cart_subtotal']) ?? 0,
      totalDiscount: asDouble(json['total_discount']) ?? 0,
      finalTotal: asDouble(json['final_total']) ?? 0,
      applied: applied,
    );
  }
}

/// Rules payload shapes the Laravel promotion engine already understands.
Map<String, dynamic> rulesForPromotionType(String type, double value) {
  switch (type) {
    case 'fixed_amount':
      return {'discount_amount': value};
    case 'bogo':
      return {
        'buy_quantity': 2,
        'get_quantity': 1,
        'discount_percentage': value,
      };
    case 'bundle':
      return {
        'bundle_price': value,
        'bundle_product_ids': <int>[],
      };
    default:
      return {'discount_percentage': value};
  }
}

/// Promotion writes on the existing `/api/promotions` routes.
abstract class PromotionAdminApi extends PromotionsApi {
  Future<Promotion> create(PromotionDraft draft);
  Future<Promotion> update(int id, PromotionDraft draft);
  Future<void> delete(int id);
  Future<Promotion> toggle(int id);
  Future<PromotionEvaluation> evaluate({
    required List<PromotionCartLine> items,
    double? subtotal,
  });
}

/// `GET/POST/PUT/DELETE /api/promotions` plus evaluate and toggle.
class PromotionsClient implements PromotionAdminApi {
  PromotionsClient({required this.http});

  PromotionsClient.fromSession({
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
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed promotion payload',
      );
    }
    return Promotion.fromJson(map);
  }

  Promotion _requirePromotion(Object? decoded) {
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed promotion payload',
      );
    }
    return Promotion.fromJson(map);
  }

  @override
  Future<Promotion> create(PromotionDraft draft) async {
    final decoded = await http.sendJson(
      'POST',
      '/promotions',
      jsonBody: draft.toJson(),
    );
    return _requirePromotion(decoded);
  }

  @override
  Future<Promotion> update(int id, PromotionDraft draft) async {
    final decoded = await http.sendJson(
      'PUT',
      '/promotions/$id',
      jsonBody: draft.toJson(),
    );
    return _requirePromotion(decoded);
  }

  @override
  Future<void> delete(int id) async {
    await http.sendJson('DELETE', '/promotions/$id');
  }

  @override
  Future<Promotion> toggle(int id) async {
    final decoded = await http.sendJson('POST', '/promotions/$id/toggle');
    return _requirePromotion(decoded);
  }

  @override
  Future<PromotionEvaluation> evaluate({
    required List<PromotionCartLine> items,
    double? subtotal,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/promotions/evaluate',
      jsonBody: {
        'items': items.map((item) => item.toJson()).toList(),
        'subtotal': ?subtotal,
      },
    );
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed promotion evaluation',
      );
    }
    return PromotionEvaluation.fromJson(map);
  }
}
