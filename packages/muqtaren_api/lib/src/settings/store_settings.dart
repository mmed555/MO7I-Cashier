import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

class SubscriptionPlanOption {
  const SubscriptionPlanOption({
    required this.id,
    required this.name,
    this.slug,
    this.description,
    this.monthlyPrice = 0,
    this.yearlyPrice = 0,
    this.currency = 'SAR',
  });

  final int id;
  final String name;
  final String? slug;
  final String? description;
  final double monthlyPrice;
  final double yearlyPrice;
  final String currency;

  factory SubscriptionPlanOption.fromJson(Map<String, dynamic> json) {
    return SubscriptionPlanOption(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'باقة').toString(),
      slug: json['slug']?.toString(),
      description: json['description']?.toString(),
      monthlyPrice: asDouble(json['monthly_price']) ?? 0,
      yearlyPrice: asDouble(json['yearly_price']) ?? 0,
      currency: (json['currency'] ?? 'SAR').toString(),
    );
  }
}

class StorePlanLimits {
  const StorePlanLimits({
    this.maxEmployees,
    this.maxBranches,
    this.maxProducts,
    this.maxWarehouses,
    this.maxInvoices,
    this.maxDevices,
  });

  final int? maxEmployees;
  final int? maxBranches;
  final int? maxProducts;
  final int? maxWarehouses;
  final int? maxInvoices;
  final int? maxDevices;

  factory StorePlanLimits.fromJson(Map<String, dynamic> json) {
    return StorePlanLimits(
      maxEmployees: asInt(json['max_employees']),
      maxBranches: asInt(json['max_branches']),
      maxProducts: asInt(json['max_products']),
      maxWarehouses: asInt(json['max_warehouses']),
      maxInvoices: asInt(json['max_invoices']),
      maxDevices: asInt(json['max_devices']),
    );
  }
}

/// `GET/PUT /api/store/settings` and `POST /api/store/subscription/change-plan`.
class StoreSettings {
  const StoreSettings({
    required this.currency,
    this.currencySymbol = '',
    this.vatRate = 0,
    this.vatMode = 'exclusive',
    this.storeName,
    this.phone,
    this.address,
    this.taxNumber,
    this.commercialRegister,
    this.receiptFooter,
    this.planId,
    this.planName,
    this.planSlug,
    this.subscriptionStatus,
    this.subscriptionExpiresAt,
    this.limits,
    this.availablePlans = const [],
  });

  final String currency;
  final String currencySymbol;
  final double vatRate;
  final String vatMode;
  final String? storeName;
  final String? phone;
  final String? address;
  final String? taxNumber;
  final String? commercialRegister;
  final String? receiptFooter;
  final int? planId;
  final String? planName;
  final String? planSlug;
  final String? subscriptionStatus;
  final String? subscriptionExpiresAt;
  final StorePlanLimits? limits;
  final List<SubscriptionPlanOption> availablePlans;

  factory StoreSettings.fromJson(Map<String, dynamic> json) {
    final plans = <SubscriptionPlanOption>[];
    final rawPlans = json['available_plans'];
    if (rawPlans is List) {
      for (final row in rawPlans) {
        if (row is Map) {
          plans.add(SubscriptionPlanOption.fromJson(jsonMap(row)));
        }
      }
    }
    final limits = json['limits'];
    return StoreSettings(
      currency: (json['currency'] ?? 'SAR').toString(),
      currencySymbol: (json['currency_symbol'] ?? '').toString(),
      vatRate: asDouble(json['vat_rate']) ?? 0,
      vatMode: (json['vat_mode'] ?? 'exclusive').toString(),
      storeName: json['store_name']?.toString(),
      phone: json['phone']?.toString(),
      address: json['address']?.toString(),
      taxNumber: json['tax_number']?.toString(),
      commercialRegister: json['commercial_register']?.toString(),
      receiptFooter: json['receipt_footer']?.toString(),
      planId: asInt(json['plan_id']),
      planName: json['plan_name']?.toString(),
      planSlug: json['plan_slug']?.toString(),
      subscriptionStatus: json['subscription_status']?.toString(),
      subscriptionExpiresAt: json['subscription_expires_at']?.toString(),
      limits: limits is Map ? StorePlanLimits.fromJson(jsonMap(limits)) : null,
      availablePlans: plans,
    );
  }
}

class StoreSettingsDraft {
  const StoreSettingsDraft({
    required this.currency,
    this.storeName,
    this.phone,
    this.address,
    this.vatRate,
    this.vatMode,
    this.taxNumber,
    this.commercialRegister,
    this.receiptFooter,
  });

  final String currency;
  final String? storeName;
  final String? phone;
  final String? address;
  final double? vatRate;
  final String? vatMode;
  final String? taxNumber;
  final String? commercialRegister;
  final String? receiptFooter;

  Map<String, Object?> toJson() {
    return {
      'currency': currency,
      if (storeName != null) 'store_name': storeName,
      if (phone != null) 'phone': phone,
      if (address != null) 'address': address,
      if (vatRate != null) 'vat_rate': vatRate,
      if (vatMode != null) 'vat_mode': vatMode,
      if (taxNumber != null) 'tax_number': taxNumber,
      if (commercialRegister != null) 'commercial_register': commercialRegister,
      if (receiptFooter != null) 'receipt_footer': receiptFooter,
    };
  }
}

abstract class StoreSettingsApi {
  Future<StoreSettings> show();
  Future<StoreSettings> update(StoreSettingsDraft draft);
  Future<StoreSettings> changePlan({required int planId});
}

class StoreSettingsClient implements StoreSettingsApi {
  StoreSettingsClient({required this.http});

  StoreSettingsClient.fromSession({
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
  Future<StoreSettings> show() async {
    final decoded = await http.getJson('/store/settings');
    return _parse(decoded);
  }

  @override
  Future<StoreSettings> update(StoreSettingsDraft draft) async {
    final decoded = await http.sendJson(
      'PUT',
      '/store/settings',
      jsonBody: draft.toJson(),
    );
    return _parse(decoded);
  }

  @override
  Future<StoreSettings> changePlan({required int planId}) async {
    final decoded = await http.sendJson(
      'POST',
      '/store/subscription/change-plan',
      jsonBody: {'plan_id': planId},
    );
    return _parse(decoded);
  }

  StoreSettings _parse(Object? decoded) {
    final map = unwrapObject(decoded);
    if (map == null) {
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed store settings payload',
      );
    }
    return StoreSettings.fromJson(map);
  }
}

const storeCurrencies = [
  'SAR',
  'EGP',
  'USD',
  'AED',
  'KWD',
  'BHD',
  'OMR',
  'QAR',
];
