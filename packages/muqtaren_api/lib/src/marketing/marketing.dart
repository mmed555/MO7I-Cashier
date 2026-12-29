import 'dart:convert';

import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

Map<String, dynamic> _top(Object? decoded) {
  if (decoded is Map<String, dynamic>) return decoded;
  if (decoded is Map) return Map<String, dynamic>.from(decoded);
  return {};
}

Map<String, dynamic> _requireMap(Object? decoded, String message) {
  final map = unwrapObject(decoded);
  if (map == null) {
    throw MuqtarenApiException(statusCode: 500, message: message);
  }
  return map;
}

class Coupon {
  const Coupon({
    required this.id,
    required this.code,
    required this.discountType,
    required this.discountValue,
    this.minSpend = 0,
    this.maxDiscount,
    this.usageLimit,
    this.timesUsed = 0,
    this.expiresAt,
    this.isActive = true,
    this.notes,
  });

  final int id;
  final String code;
  final String discountType;
  final double discountValue;
  final double minSpend;
  final double? maxDiscount;
  final int? usageLimit;
  final int timesUsed;
  final String? expiresAt;
  final bool isActive;
  final String? notes;

  factory Coupon.fromJson(Map<String, dynamic> json) {
    return Coupon(
      id: asInt(json['id']) ?? 0,
      code: (json['code'] ?? '').toString(),
      discountType: (json['discount_type'] ?? 'percentage').toString(),
      discountValue: asDouble(json['discount_value']) ?? 0,
      minSpend: asDouble(json['min_spend']) ?? 0,
      maxDiscount: asDouble(json['max_discount']),
      usageLimit: asInt(json['usage_limit']),
      timesUsed: asInt(json['times_used']) ?? 0,
      expiresAt: json['expires_at']?.toString(),
      isActive: asBool(json['is_active'], fallback: true),
      notes: json['notes']?.toString(),
    );
  }
}

class CouponDraft {
  const CouponDraft({
    required this.code,
    required this.discountType,
    required this.discountValue,
    this.minSpend = 0,
    this.maxDiscount,
    this.usageLimit,
    this.expiresAt,
    this.isActive = true,
    this.notes,
  });

  final String code;
  final String discountType;
  final double discountValue;
  final double minSpend;
  final double? maxDiscount;
  final int? usageLimit;
  final String? expiresAt;
  final bool isActive;
  final String? notes;

  Map<String, dynamic> toJson() => {
        'code': code.trim(),
        'discount_type': discountType,
        'discount_value': discountValue,
        'min_spend': minSpend,
        'is_active': isActive,
        if (maxDiscount != null) 'max_discount': maxDiscount,
        if (usageLimit != null) 'usage_limit': usageLimit,
        if (expiresAt != null && expiresAt!.trim().isNotEmpty)
          'expires_at': expiresAt!.trim(),
        if (notes != null && notes!.trim().isNotEmpty) 'notes': notes!.trim(),
      };
}

class CouponCheck {
  const CouponCheck({
    required this.valid,
    required this.discount,
    required this.message,
    this.code,
  });

  final bool valid;
  final double discount;
  final String message;
  final String? code;

  factory CouponCheck.fromJson(Map<String, dynamic> json) {
    return CouponCheck(
      valid: asBool(json['valid']),
      discount: asDouble(json['discount']) ?? 0,
      message: (json['message'] ?? '').toString(),
      code: json['code']?.toString(),
    );
  }
}

class CouponRedemption {
  const CouponRedemption({required this.timesUsed, required this.message});

  final int timesUsed;
  final String message;
}

class LoyaltyBalance {
  const LoyaltyBalance({
    required this.customerId,
    required this.customerName,
    required this.points,
    required this.discountValue,
    this.spendPerPoint = 10,
    this.discountPerPoint = 0.1,
  });

  final int customerId;
  final String customerName;
  final int points;
  final double discountValue;
  final double spendPerPoint;
  final double discountPerPoint;

  factory LoyaltyBalance.fromJson(Map<String, dynamic> json) {
    return LoyaltyBalance(
      customerId: asInt(json['customer_id']) ?? 0,
      customerName: (json['customer_name'] ?? 'عميل').toString(),
      points: asInt(json['loyalty_points']) ?? 0,
      discountValue: asDouble(json['discount_value']) ?? 0,
      spendPerPoint: asDouble(json['spend_per_point']) ?? 10,
      discountPerPoint: asDouble(json['discount_per_point']) ?? 0.1,
    );
  }
}

class LoyaltyEntry {
  const LoyaltyEntry({
    required this.id,
    required this.type,
    this.pointsEarned = 0,
    this.pointsRedeemed = 0,
    this.balanceAfter = 0,
    this.amountSpent = 0,
    this.notes,
  });

  final int id;
  final String type;
  final int pointsEarned;
  final int pointsRedeemed;
  final int balanceAfter;
  final double amountSpent;
  final String? notes;

  factory LoyaltyEntry.fromJson(Map<String, dynamic> json) {
    return LoyaltyEntry(
      id: asInt(json['id']) ?? 0,
      type: (json['type'] ?? 'earn').toString(),
      pointsEarned: asInt(json['points_earned']) ?? 0,
      pointsRedeemed: asInt(json['points_redeemed']) ?? 0,
      balanceAfter: asInt(json['balance_after']) ?? 0,
      amountSpent: asDouble(json['amount_spent']) ?? 0,
      notes: json['notes']?.toString(),
    );
  }
}

class LoyaltyMutation {
  const LoyaltyMutation({
    required this.balance,
    required this.message,
    this.points = 0,
    this.discount = 0,
  });

  final int balance;
  final String message;
  final int points;
  final double discount;

  factory LoyaltyMutation.fromEnvelope(Object? decoded) {
    final top = _top(decoded);
    final data = top['data'];
    final recordRaw = data is Map
        ? data
        : (top['record'] is Map ? top['record'] as Map : null);
    final record = recordRaw == null
        ? null
        : Map<String, dynamic>.from(recordRaw);
    return LoyaltyMutation(
      balance: asInt(top['new_balance']) ??
          asInt(top['remaining_balance']) ??
          asInt(record?['balance_after']) ??
          0,
      points: asInt(top['points_redeemed']) ??
          asInt(record?['points_earned']) ??
          asInt(record?['points_redeemed']) ??
          0,
      discount: asDouble(top['discount_amount']) ??
          asDouble(record?['discount_received']) ??
          0,
      message: (top['message'] ?? '').toString(),
    );
  }
}

class QuotationLine {
  const QuotationLine({
    required this.productName,
    required this.quantity,
    required this.unitPrice,
    this.productId,
    this.unitName = 'قطعة',
    this.totalAmount = 0,
  });

  final String productName;
  final double quantity;
  final double unitPrice;
  final int? productId;
  final String unitName;
  final double totalAmount;

  factory QuotationLine.fromJson(Map<String, dynamic> json) {
    return QuotationLine(
      productName: (json['product_name'] ?? 'صنف').toString(),
      quantity: asDouble(json['quantity']) ?? 0,
      unitPrice: asDouble(json['unit_price']) ?? 0,
      productId: asInt(json['product_id']),
      unitName: (json['unit_name'] ?? 'قطعة').toString(),
      totalAmount: asDouble(json['total_amount']) ?? 0,
    );
  }

  Map<String, dynamic> toJson() => {
        'product_name': productName.trim(),
        'quantity': quantity,
        'unit_price': unitPrice,
        'unit_name': unitName,
        if (productId != null) 'product_id': productId,
      };
}

class PriceQuote {
  const PriceQuote({
    required this.id,
    required this.quoteNumber,
    required this.status,
    required this.totalAmount,
    this.customerName,
    this.customerPhone,
    this.items = const [],
  });

  final int id;
  final String quoteNumber;
  final String status;
  final double totalAmount;
  final String? customerName;
  final String? customerPhone;
  final List<QuotationLine> items;

  factory PriceQuote.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    final items = <QuotationLine>[];
    if (rawItems is List) {
      for (final row in rawItems) {
        if (row is Map) {
          items.add(QuotationLine.fromJson(Map<String, dynamic>.from(row)));
        }
      }
    }
    return PriceQuote(
      id: asInt(json['id']) ?? 0,
      quoteNumber: (json['quote_number'] ?? json['id'] ?? '').toString(),
      status: (json['status'] ?? 'draft').toString(),
      totalAmount: asDouble(json['total_amount']) ?? 0,
      customerName: json['customer_name']?.toString() ??
          relationText(json['customer'], fallback: ''),
      customerPhone: json['customer_phone']?.toString(),
      items: items,
    );
  }
}

class QuotationDraft {
  const QuotationDraft({
    required this.items,
    this.customerId,
    this.customerName,
    this.customerPhone,
    this.notes,
    this.validUntil,
  });

  final List<QuotationLine> items;
  final int? customerId;
  final String? customerName;
  final String? customerPhone;
  final String? notes;
  final String? validUntil;

  Map<String, dynamic> toJson() => {
        'items': items.map((item) => item.toJson()).toList(),
        if (customerId != null) 'customer_id': customerId,
        if (customerName != null && customerName!.trim().isNotEmpty)
          'customer_name': customerName!.trim(),
        if (customerPhone != null && customerPhone!.trim().isNotEmpty)
          'customer_phone': customerPhone!.trim(),
        if (notes != null && notes!.trim().isNotEmpty) 'notes': notes!.trim(),
        if (validUntil != null && validUntil!.trim().isNotEmpty)
          'valid_until': validUntil!.trim(),
      };
}

class QuotationConversion {
  const QuotationConversion({
    required this.quotationId,
    required this.quoteNumber,
    required this.salesInvoiceId,
    required this.invoiceNo,
    this.totalNet = 0,
  });

  final int quotationId;
  final String quoteNumber;
  final int salesInvoiceId;
  final String invoiceNo;
  final double totalNet;

  factory QuotationConversion.fromJson(Map<String, dynamic> json) {
    return QuotationConversion(
      quotationId: asInt(json['quotation_id']) ?? 0,
      quoteNumber: (json['quote_number'] ?? '').toString(),
      salesInvoiceId: asInt(json['sales_invoice_id']) ?? 0,
      invoiceNo: (json['invoice_no'] ?? '').toString(),
      totalNet: asDouble(json['total_net']) ?? 0,
    );
  }
}

class WhatsAppSessionRecord {
  const WhatsAppSessionRecord({
    required this.id,
    required this.sessionName,
    required this.status,
    this.phoneNumber,
    this.provider = 'wasender',
    this.isDefault = false,
    this.isByoKey = false,
  });

  final int id;
  final String sessionName;
  final String status;
  final String? phoneNumber;
  final String provider;
  final bool isDefault;
  final bool isByoKey;

  factory WhatsAppSessionRecord.fromJson(Map<String, dynamic> json) {
    return WhatsAppSessionRecord(
      id: asInt(json['id']) ?? 0,
      sessionName: (json['session_name'] ?? 'جلسة').toString(),
      status: (json['status'] ?? 'disconnected').toString(),
      phoneNumber: json['phone_number']?.toString(),
      provider: (json['provider'] ?? 'baileys').toString(),
      isDefault: asBool(json['is_default']),
      isByoKey: asBool(json['is_byo_key']),
    );
  }
}

class WhatsAppQr {
  const WhatsAppQr({
    required this.sessionId,
    required this.status,
    this.qrCode,
    this.expiresInSeconds,
  });

  final int sessionId;
  final String status;
  final String? qrCode;
  final int? expiresInSeconds;

  factory WhatsAppQr.fromJson(Map<String, dynamic> json) {
    return WhatsAppQr(
      sessionId: asInt(json['session_id']) ?? 0,
      status: (json['status'] ?? '').toString(),
      qrCode: json['qr_code']?.toString(),
      expiresInSeconds: asInt(json['expires_in_seconds']),
    );
  }
}

class WhatsAppTemplateRecord {
  const WhatsAppTemplateRecord({
    required this.id,
    required this.name,
    required this.code,
    required this.category,
    required this.messageBody,
    this.isActive = true,
  });

  final int id;
  final String name;
  final String code;
  final String category;
  final String messageBody;
  final bool isActive;

  factory WhatsAppTemplateRecord.fromJson(Map<String, dynamic> json) {
    return WhatsAppTemplateRecord(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'قالب').toString(),
      code: (json['code'] ?? '').toString(),
      category: (json['category'] ?? 'general').toString(),
      messageBody: (json['message_body'] ?? '').toString(),
      isActive: asBool(json['is_active'], fallback: true),
    );
  }
}

class WhatsAppTemplateDraft {
  const WhatsAppTemplateDraft({
    required this.name,
    required this.code,
    required this.category,
    required this.messageBody,
    this.isActive = true,
  });

  final String name;
  final String code;
  final String category;
  final String messageBody;
  final bool isActive;

  Map<String, dynamic> toJson() => {
        'name': name.trim(),
        'code': code.trim(),
        'category': category.trim(),
        'message_body': messageBody.trim(),
        'is_active': isActive,
      };
}

class WhatsAppCampaignRecord {
  const WhatsAppCampaignRecord({
    required this.id,
    required this.name,
    required this.status,
    required this.messageBody,
    this.targetSegment = 'all',
    this.totalRecipients = 0,
    this.sentCount = 0,
    this.failedCount = 0,
  });

  final int id;
  final String name;
  final String status;
  final String messageBody;
  final String targetSegment;
  final int totalRecipients;
  final int sentCount;
  final int failedCount;

  factory WhatsAppCampaignRecord.fromJson(Map<String, dynamic> json) {
    return WhatsAppCampaignRecord(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'حملة').toString(),
      status: (json['status'] ?? 'draft').toString(),
      messageBody: (json['message_body'] ?? '').toString(),
      targetSegment: (json['target_segment'] ?? 'all').toString(),
      totalRecipients: asInt(json['total_recipients']) ?? 0,
      sentCount: asInt(json['sent_count']) ?? 0,
      failedCount: asInt(json['failed_count']) ?? 0,
    );
  }
}

class WhatsAppCampaignDraft {
  const WhatsAppCampaignDraft({
    required this.name,
    required this.messageBody,
    this.targetSegment = 'all',
    this.sessionId,
    this.templateId,
    this.rateLimitPerMinute,
  });

  final String name;
  final String messageBody;
  final String targetSegment;
  final int? sessionId;
  final int? templateId;
  final int? rateLimitPerMinute;

  Map<String, dynamic> toJson() => {
        'name': name.trim(),
        'message_body': messageBody.trim(),
        'target_segment': targetSegment,
        if (sessionId != null) 'session_id': sessionId,
        if (templateId != null) 'template_id': templateId,
        if (rateLimitPerMinute != null)
          'rate_limit_per_minute': rateLimitPerMinute,
      };
}

class WhatsAppLogRecord {
  const WhatsAppLogRecord({
    required this.id,
    required this.recipientPhone,
    required this.status,
    this.recipientName,
    this.messageBody = '',
    this.messageType = 'custom',
  });

  final int id;
  final String recipientPhone;
  final String status;
  final String? recipientName;
  final String messageBody;
  final String messageType;

  factory WhatsAppLogRecord.fromJson(Map<String, dynamic> json) {
    return WhatsAppLogRecord(
      id: asInt(json['id']) ?? 0,
      recipientPhone: (json['recipient_phone'] ?? '').toString(),
      status: (json['status'] ?? '').toString(),
      recipientName: json['recipient_name']?.toString(),
      messageBody: (json['message_body'] ?? '').toString(),
      messageType: (json['message_type'] ?? 'custom').toString(),
    );
  }
}

class WhatsAppStats {
  const WhatsAppStats({
    this.totalMessages = 0,
    this.deliveredCount = 0,
    this.failedCount = 0,
    this.deliveryRate = 0,
    this.activeSessions = 0,
    this.totalCampaigns = 0,
  });

  final int totalMessages;
  final int deliveredCount;
  final int failedCount;
  final double deliveryRate;
  final int activeSessions;
  final int totalCampaigns;

  factory WhatsAppStats.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const WhatsAppStats();
    return WhatsAppStats(
      totalMessages: asInt(json['total_messages_sent']) ?? 0,
      deliveredCount: asInt(json['delivered_count']) ?? 0,
      failedCount: asInt(json['failed_count']) ?? 0,
      deliveryRate: asDouble(json['delivery_rate']) ?? 0,
      activeSessions: asInt(json['active_sessions_count']) ?? 0,
      totalCampaigns: asInt(json['total_campaigns_count']) ?? 0,
    );
  }
}

class WhatsAppOptOutRecord {
  const WhatsAppOptOutRecord({
    required this.id,
    required this.phone,
    this.reason,
    this.source = 'manual',
  });

  final int id;
  final String phone;
  final String? reason;
  final String source;

  factory WhatsAppOptOutRecord.fromJson(Map<String, dynamic> json) {
    return WhatsAppOptOutRecord(
      id: asInt(json['id']) ?? 0,
      phone: (json['phone'] ?? '').toString(),
      reason: json['reason']?.toString(),
      source: (json['source'] ?? 'manual').toString(),
    );
  }
}

class WhatsAppConfigStatusRecord {
  const WhatsAppConfigStatusRecord({
    this.planEnabled = true,
    this.disabledReason,
    this.monthlyMessagesUsed = 0,
    this.monthlyMessageLimit,
    this.sessionsCount = 0,
    this.maxSessions,
    this.quietHoursEnabled = false,
  });

  final bool planEnabled;
  final String? disabledReason;
  final int monthlyMessagesUsed;
  final int? monthlyMessageLimit;
  final int sessionsCount;
  final int? maxSessions;
  final bool quietHoursEnabled;

  factory WhatsAppConfigStatusRecord.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const WhatsAppConfigStatusRecord();
    final planRaw = json['plan_status'];
    final plan = planRaw is Map ? Map<String, dynamic>.from(planRaw) : null;
    return WhatsAppConfigStatusRecord(
      planEnabled: plan == null ? true : asBool(plan['enabled'], fallback: true),
      disabledReason: plan?['disabled_reason']?.toString(),
      monthlyMessagesUsed: asInt(plan?['monthly_messages_used']) ?? 0,
      monthlyMessageLimit: asInt(plan?['monthly_message_limit']),
      sessionsCount: asInt(plan?['sessions_count']) ?? 0,
      maxSessions: asInt(plan?['max_sessions']),
      quietHoursEnabled: asBool(json['quiet_hours_enabled']),
    );
  }
}

/// Coupons, loyalty, quotations, and WhatsApp admin on existing Laravel routes.
abstract class MarketingApi {
  Future<List<Coupon>> listCoupons({String? search});
  Future<Coupon> createCoupon(CouponDraft draft);
  Future<Coupon> updateCoupon(int id, CouponDraft draft);
  Future<void> deleteCoupon(int id);
  Future<CouponCheck> validateCoupon({
    required String code,
    required double subtotal,
  });
  Future<CouponRedemption> redeemCoupon({
    required String code,
    double? subtotal,
  });

  Future<LoyaltyBalance> loyaltyBalance(int customerId);
  Future<List<LoyaltyEntry>> loyaltyHistory(int customerId);
  Future<LoyaltyMutation> earnLoyalty({
    required int customerId,
    required double amountSpent,
    String? notes,
  });
  Future<LoyaltyMutation> redeemLoyalty({
    required int customerId,
    required int points,
    String? notes,
  });
  Future<LoyaltyMutation> adjustLoyalty({
    required int customerId,
    required int pointsChange,
    required String notes,
  });

  Future<List<PriceQuote>> listQuotations({String? search, String? status});
  Future<PriceQuote> createQuotation(QuotationDraft draft);
  Future<PriceQuote> updateQuotationStatus(int id, String status);
  Future<QuotationConversion> convertQuotation(int id);
  Future<void> deleteQuotation(int id);

  Future<WhatsAppConfigStatusRecord> whatsAppConfigStatus();
  Future<WhatsAppStats> whatsAppStats();
  Future<List<WhatsAppSessionRecord>> listWhatsAppSessions();
  Future<WhatsAppSessionRecord> createWhatsAppSession({
    required String sessionName,
    String? phoneNumber,
    String provider = 'wasender',
    bool isDefault = false,
    String? apiKey,
    String? webhookSecret,
  });
  Future<WhatsAppQr> whatsAppQr(int sessionId);
  Future<WhatsAppSessionRecord> syncWhatsAppSessionStatus(int sessionId);
  Future<WhatsAppSessionRecord> connectWhatsAppSession({
    required int sessionId,
    required String phoneNumber,
  });
  Future<WhatsAppSessionRecord> disconnectWhatsAppSession(int sessionId);
  Future<void> deleteWhatsAppSession(int sessionId, {bool force = false});
  Future<List<WhatsAppTemplateRecord>> listWhatsAppTemplates();
  Future<List<WhatsAppTemplateRecord>> seedDefaultWhatsAppTemplates();
  Future<WhatsAppTemplateRecord> createWhatsAppTemplate(
    WhatsAppTemplateDraft draft,
  );
  Future<void> deleteWhatsAppTemplate(int id);
  Future<List<WhatsAppOptOutRecord>> listWhatsAppOptOuts();
  Future<WhatsAppOptOutRecord> addWhatsAppOptOut({
    required String phone,
    String? reason,
  });
  Future<void> deleteWhatsAppOptOut(int id);
  Future<List<WhatsAppCampaignRecord>> listWhatsAppCampaigns();
  Future<WhatsAppCampaignRecord> createWhatsAppCampaign(
    WhatsAppCampaignDraft draft,
  );
  Future<WhatsAppCampaignRecord> launchWhatsAppCampaign(int id);
  Future<List<WhatsAppLogRecord>> listWhatsAppLogs({String? search});
  Future<WhatsAppLogRecord> sendWhatsAppMessage({
    required String phone,
    required String message,
    String? recipientName,
    int? sessionId,
  });
}

class MarketingClient implements MarketingApi {
  MarketingClient({required this.http});

  MarketingClient.fromSession({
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
  Future<List<Coupon>> listCoupons({String? search}) async {
    final query = <String, String>{'per_page': '50'};
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }
    final decoded = await http.getJson('/coupons', query: query);
    return unwrapObjectList(decoded).map(Coupon.fromJson).toList();
  }

  @override
  Future<Coupon> createCoupon(CouponDraft draft) async {
    final decoded = await http.sendJson(
      'POST',
      '/coupons',
      jsonBody: draft.toJson(),
    );
    return Coupon.fromJson(_requireMap(decoded, 'Malformed coupon payload'));
  }

  @override
  Future<Coupon> updateCoupon(int id, CouponDraft draft) async {
    final decoded = await http.sendJson(
      'PUT',
      '/coupons/$id',
      jsonBody: draft.toJson(),
    );
    return Coupon.fromJson(_requireMap(decoded, 'Malformed coupon payload'));
  }

  @override
  Future<void> deleteCoupon(int id) async {
    await http.sendJson('DELETE', '/coupons/$id');
  }

  @override
  Future<CouponCheck> validateCoupon({
    required String code,
    required double subtotal,
  }) async {
    try {
      final decoded = await http.sendJson(
        'POST',
        '/coupons/validate',
        jsonBody: {'code': code.trim(), 'subtotal': subtotal},
      );
      return CouponCheck.fromJson(_top(decoded));
    } on MuqtarenApiException catch (error) {
      final body = error.body;
      if (body != null && error.statusCode < 500) {
        try {
          final decoded = jsonDecode(body);
          if (decoded is Map) {
            return CouponCheck.fromJson(Map<String, dynamic>.from(decoded));
          }
        } catch (_) {
          // Fall through to the original HTTP error.
        }
      }
      rethrow;
    }
  }

  @override
  Future<CouponRedemption> redeemCoupon({
    required String code,
    double? subtotal,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/coupons/redeem',
      jsonBody: {
        'code': code.trim(),
        'subtotal': ?subtotal,
      },
    );
    final map = _top(decoded);
    return CouponRedemption(
      timesUsed: asInt(map['times_used']) ?? 0,
      message: (map['message'] ?? '').toString(),
    );
  }

  @override
  Future<LoyaltyBalance> loyaltyBalance(int customerId) async {
    final decoded = await http.getJson('/loyalty/balance/$customerId');
    return LoyaltyBalance.fromJson(
      _requireMap(decoded, 'Malformed loyalty balance'),
    );
  }

  @override
  Future<List<LoyaltyEntry>> loyaltyHistory(int customerId) async {
    final decoded = await http.getJson(
      '/loyalty/history/$customerId',
      query: const {'per_page': '20'},
    );
    return unwrapObjectList(decoded).map(LoyaltyEntry.fromJson).toList();
  }

  @override
  Future<LoyaltyMutation> earnLoyalty({
    required int customerId,
    required double amountSpent,
    String? notes,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/loyalty/earn',
      jsonBody: {
        'customer_id': customerId,
        'amount_spent': amountSpent,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      },
    );
    return LoyaltyMutation.fromEnvelope(decoded);
  }

  @override
  Future<LoyaltyMutation> redeemLoyalty({
    required int customerId,
    required int points,
    String? notes,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/loyalty/redeem',
      jsonBody: {
        'customer_id': customerId,
        'points': points,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      },
    );
    return LoyaltyMutation.fromEnvelope(decoded);
  }

  @override
  Future<LoyaltyMutation> adjustLoyalty({
    required int customerId,
    required int pointsChange,
    required String notes,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/loyalty/adjust',
      jsonBody: {
        'customer_id': customerId,
        'points_change': pointsChange,
        'notes': notes.trim(),
      },
    );
    return LoyaltyMutation.fromEnvelope(decoded);
  }

  @override
  Future<List<PriceQuote>> listQuotations({
    String? search,
    String? status,
  }) async {
    final query = <String, String>{'per_page': '50'};
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }
    if (status != null && status.trim().isNotEmpty) {
      query['status'] = status.trim();
    }
    final decoded = await http.getJson('/quotations', query: query);
    return unwrapObjectList(decoded).map(PriceQuote.fromJson).toList();
  }

  @override
  Future<PriceQuote> createQuotation(QuotationDraft draft) async {
    final decoded = await http.sendJson(
      'POST',
      '/quotations',
      jsonBody: draft.toJson(),
    );
    return PriceQuote.fromJson(
      _requireMap(decoded, 'Malformed quotation payload'),
    );
  }

  @override
  Future<PriceQuote> updateQuotationStatus(int id, String status) async {
    final decoded = await http.sendJson(
      'POST',
      '/quotations/$id/status',
      jsonBody: {'status': status},
    );
    return PriceQuote.fromJson(
      _requireMap(decoded, 'Malformed quotation payload'),
    );
  }

  @override
  Future<QuotationConversion> convertQuotation(int id) async {
    final decoded = await http.sendJson('POST', '/quotations/$id/convert');
    return QuotationConversion.fromJson(
      _requireMap(decoded, 'Malformed quotation conversion'),
    );
  }

  @override
  Future<void> deleteQuotation(int id) async {
    await http.sendJson('DELETE', '/quotations/$id');
  }

  @override
  Future<WhatsAppStats> whatsAppStats() async {
    final decoded = await http.getJson('/whatsapp/stats');
    final map = unwrapObject(decoded);
    return WhatsAppStats.fromJson(map);
  }

  @override
  Future<List<WhatsAppSessionRecord>> listWhatsAppSessions() async {
    final decoded = await http.getJson('/whatsapp/sessions');
    return unwrapObjectList(decoded)
        .map(WhatsAppSessionRecord.fromJson)
        .toList();
  }

  @override
  Future<WhatsAppSessionRecord> createWhatsAppSession({
    required String sessionName,
    String? phoneNumber,
    String provider = 'wasender',
    bool isDefault = false,
    String? apiKey,
    String? webhookSecret,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/whatsapp/sessions',
      jsonBody: {
        'session_name': sessionName.trim(),
        'provider': provider,
        'is_default': isDefault,
        if (phoneNumber != null && phoneNumber.trim().isNotEmpty)
          'phone_number': phoneNumber.trim(),
        if (apiKey != null && apiKey.trim().isNotEmpty)
          'api_key': apiKey.trim(),
        if (webhookSecret != null && webhookSecret.trim().isNotEmpty)
          'webhook_secret': webhookSecret.trim(),
      },
    );
    return WhatsAppSessionRecord.fromJson(
      _requireMap(decoded, 'Malformed WhatsApp session'),
    );
  }

  @override
  Future<WhatsAppQr> whatsAppQr(int sessionId) async {
    final decoded = await http.sendJson(
      'POST',
      '/whatsapp/sessions/$sessionId/qr',
    );
    return WhatsAppQr.fromJson(_requireMap(decoded, 'Malformed WhatsApp QR'));
  }

  @override
  Future<WhatsAppSessionRecord> syncWhatsAppSessionStatus(int sessionId) async {
    final decoded = await http.sendJson(
      'POST',
      '/whatsapp/sessions/$sessionId/sync-status',
    );
    return WhatsAppSessionRecord.fromJson(
      _requireMap(decoded, 'Malformed WhatsApp session'),
    );
  }

  @override
  Future<WhatsAppSessionRecord> connectWhatsAppSession({
    required int sessionId,
    required String phoneNumber,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/whatsapp/sessions/$sessionId/connect',
      jsonBody: {'phone_number': phoneNumber.trim()},
    );
    return WhatsAppSessionRecord.fromJson(
      _requireMap(decoded, 'Malformed WhatsApp session'),
    );
  }

  @override
  Future<WhatsAppSessionRecord> disconnectWhatsAppSession(int sessionId) async {
    final decoded = await http.sendJson(
      'POST',
      '/whatsapp/sessions/$sessionId/disconnect',
    );
    return WhatsAppSessionRecord.fromJson(
      _requireMap(decoded, 'Malformed WhatsApp session'),
    );
  }

  @override
  Future<void> deleteWhatsAppSession(int sessionId, {bool force = false}) async {
    final path = force
        ? '/whatsapp/sessions/$sessionId?force=1'
        : '/whatsapp/sessions/$sessionId';
    await http.sendJson('DELETE', path);
  }

  @override
  Future<List<WhatsAppTemplateRecord>> listWhatsAppTemplates() async {
    final decoded = await http.getJson('/whatsapp/templates');
    return unwrapObjectList(decoded)
        .map(WhatsAppTemplateRecord.fromJson)
        .toList();
  }

  @override
  Future<WhatsAppTemplateRecord> createWhatsAppTemplate(
    WhatsAppTemplateDraft draft,
  ) async {
    final decoded = await http.sendJson(
      'POST',
      '/whatsapp/templates',
      jsonBody: draft.toJson(),
    );
    return WhatsAppTemplateRecord.fromJson(
      _requireMap(decoded, 'Malformed WhatsApp template'),
    );
  }

  @override
  Future<void> deleteWhatsAppTemplate(int id) async {
    await http.sendJson('DELETE', '/whatsapp/templates/$id');
  }

  @override
  Future<List<WhatsAppCampaignRecord>> listWhatsAppCampaigns() async {
    final decoded = await http.getJson('/whatsapp/campaigns');
    return unwrapObjectList(decoded)
        .map(WhatsAppCampaignRecord.fromJson)
        .toList();
  }

  @override
  Future<WhatsAppCampaignRecord> createWhatsAppCampaign(
    WhatsAppCampaignDraft draft,
  ) async {
    final decoded = await http.sendJson(
      'POST',
      '/whatsapp/campaigns',
      jsonBody: draft.toJson(),
    );
    return WhatsAppCampaignRecord.fromJson(
      _requireMap(decoded, 'Malformed WhatsApp campaign'),
    );
  }

  @override
  Future<WhatsAppCampaignRecord> launchWhatsAppCampaign(int id) async {
    final decoded = await http.sendJson('POST', '/whatsapp/campaigns/$id/launch');
    return WhatsAppCampaignRecord.fromJson(
      _requireMap(decoded, 'Malformed WhatsApp campaign'),
    );
  }

  @override
  Future<List<WhatsAppLogRecord>> listWhatsAppLogs({String? search}) async {
    final query = <String, String>{'per_page': '50'};
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }
    final decoded = await http.getJson('/whatsapp/logs', query: query);
    return unwrapObjectList(decoded).map(WhatsAppLogRecord.fromJson).toList();
  }

  @override
  Future<WhatsAppConfigStatusRecord> whatsAppConfigStatus() async {
    final decoded = await http.getJson('/whatsapp/config-status');
    return WhatsAppConfigStatusRecord.fromJson(unwrapObject(decoded));
  }

  @override
  Future<List<WhatsAppTemplateRecord>> seedDefaultWhatsAppTemplates() async {
    final decoded = await http.sendJson('POST', '/whatsapp/templates/seed-defaults');
    return unwrapObjectList(decoded)
        .map(WhatsAppTemplateRecord.fromJson)
        .toList();
  }

  @override
  Future<List<WhatsAppOptOutRecord>> listWhatsAppOptOuts() async {
    final decoded = await http.getJson('/whatsapp/opt-outs');
    return unwrapObjectList(decoded)
        .map(WhatsAppOptOutRecord.fromJson)
        .toList();
  }

  @override
  Future<WhatsAppOptOutRecord> addWhatsAppOptOut({
    required String phone,
    String? reason,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/whatsapp/opt-outs',
      jsonBody: {
        'phone': phone.trim(),
        if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
      },
    );
    return WhatsAppOptOutRecord.fromJson(
      _requireMap(decoded, 'Malformed WhatsApp opt-out'),
    );
  }

  @override
  Future<void> deleteWhatsAppOptOut(int id) async {
    await http.sendJson('DELETE', '/whatsapp/opt-outs/$id');
  }

  @override
  Future<WhatsAppLogRecord> sendWhatsAppMessage({
    required String phone,
    required String message,
    String? recipientName,
    int? sessionId,
  }) async {
    final decoded = await http.sendJson(
      'POST',
      '/whatsapp/send',
      jsonBody: {
        'phone': phone.trim(),
        'message': message.trim(),
        if (recipientName != null && recipientName.trim().isNotEmpty)
          'recipient_name': recipientName.trim(),
        'session_id': ?sessionId,
      },
    );
    return WhatsAppLogRecord.fromJson(
      _requireMap(decoded, 'Malformed WhatsApp log'),
    );
  }
}
