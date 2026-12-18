import '../json_helpers.dart';

/// Tenant promotion from `GET /api/promotions` / `{id}`.
class Promotion {
  const Promotion({
    required this.id,
    required this.name,
    required this.type,
    required this.isActive,
    this.description,
    this.startDate,
    this.endDate,
    this.minPurchaseAmount = 0,
    this.priority = 0,
    this.rulesPayload = const {},
  });

  final int id;
  final String name;
  final String type;
  final bool isActive;
  final String? description;
  final String? startDate;
  final String? endDate;
  final double minPurchaseAmount;
  final int priority;
  final Map<String, dynamic> rulesPayload;

  factory Promotion.fromJson(Map<String, dynamic> json) {
    Map<String, dynamic> rules = const {};
    final rawRules = json['rules_payload'] ?? json['rulesPayload'];
    if (rawRules is Map<String, dynamic>) {
      rules = rawRules;
    } else if (rawRules is Map) {
      rules = Map<String, dynamic>.from(rawRules);
    }

    return Promotion(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'عرض').toString(),
      type: (json['type'] ?? 'percentage').toString(),
      isActive: asBool(
        json['is_active'] ?? json['isActive'],
        fallback: true,
      ),
      description: json['description']?.toString(),
      startDate:
          json['start_date']?.toString() ?? json['startDate']?.toString(),
      endDate: json['end_date']?.toString() ?? json['endDate']?.toString(),
      minPurchaseAmount: asDouble(json['min_purchase_amount']) ??
          asDouble(json['minPurchaseAmount']) ??
          0,
      priority: asInt(json['priority']) ?? 0,
      rulesPayload: rules,
    );
  }
}
