import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';
import 'package:muqtaren_api/auth.dart';
import 'package:muqtaren_api/muqtaren_api.dart';

const _session = SanctumSession(
  token: 'tok',
  tenantId: 1,
  userName: 'cashier',
  userEmail: 'c@example.com',
);

class _Promos implements PromotionAdminApi {
  PromotionDraft? created;
  int toggled = 0;
  int evaluated = 0;

  @override
  Future<Promotion> create(PromotionDraft draft) async {
    created = draft;
    return Promotion(
      id: 9,
      name: draft.name,
      type: draft.type,
      isActive: true,
      rulesPayload: draft.rulesPayload,
    );
  }

  @override
  Future<void> delete(int id) async {}

  @override
  Future<PromotionEvaluation> evaluate({
    required List<PromotionCartLine> items,
    double? subtotal,
  }) async {
    evaluated += 1;
    return const PromotionEvaluation(
      cartSubtotal: 20,
      totalDiscount: 2,
      finalTotal: 18,
    );
  }

  @override
  Future<Promotion> getById(int id) async {
    return const Promotion(id: 1, name: 'رمضان', type: 'percentage', isActive: true);
  }

  @override
  Future<PromotionsResult> list({String? search, int perPage = 50}) async {
    return const PromotionsResult(
      promotions: [
        Promotion(
          id: 1,
          name: 'رمضان',
          type: 'percentage',
          isActive: true,
          rulesPayload: {'discount_percentage': 10},
          minPurchaseAmount: 50,
        ),
      ],
      total: 1,
    );
  }

  @override
  Future<Promotion> toggle(int id) async {
    toggled += 1;
    return const Promotion(id: 1, name: 'رمضان', type: 'percentage', isActive: false);
  }

  @override
  Future<Promotion> update(int id, PromotionDraft draft) async {
    return Promotion(id: id, name: draft.name, type: draft.type, isActive: true);
  }
}

class _Marketing implements MarketingApi {
  String? checkedCode;
  int? loyaltyCustomer;
  int? converted;
  int? launched;
  WhatsAppTemplateDraft? template;

  @override
  Future<LoyaltyMutation> adjustLoyalty({
    required int customerId,
    required int pointsChange,
    required String notes,
  }) async {
    return const LoyaltyMutation(balance: 5, message: 'تم');
  }

  @override
  Future<WhatsAppSessionRecord> connectWhatsAppSession({
    required int sessionId,
    required String phoneNumber,
  }) async {
    return WhatsAppSessionRecord(
      id: sessionId,
      sessionName: 'المتجر',
      status: 'connected',
      phoneNumber: phoneNumber,
    );
  }

  @override
  Future<QuotationConversion> convertQuotation(int id) async {
    converted = id;
    return const QuotationConversion(
      quotationId: 4,
      quoteNumber: 'QUO-4',
      salesInvoiceId: 9,
      invoiceNo: 'INV-9',
    );
  }

  @override
  Future<Coupon> createCoupon(CouponDraft draft) async {
    return Coupon(
      id: 2,
      code: draft.code,
      discountType: draft.discountType,
      discountValue: draft.discountValue,
    );
  }

  @override
  Future<PriceQuote> createQuotation(QuotationDraft draft) async {
    return PriceQuote(
      id: 5,
      quoteNumber: 'QUO-5',
      status: 'draft',
      totalAmount: 10,
      customerName: draft.customerName,
      items: draft.items,
    );
  }

  @override
  Future<WhatsAppCampaignRecord> createWhatsAppCampaign(
    WhatsAppCampaignDraft draft,
  ) async {
    return WhatsAppCampaignRecord(
      id: 3,
      name: draft.name,
      status: 'draft',
      messageBody: draft.messageBody,
      targetSegment: draft.targetSegment,
    );
  }

  @override
  Future<WhatsAppSessionRecord> createWhatsAppSession({
    required String sessionName,
    String? phoneNumber,
    String provider = 'baileys',
    bool isDefault = false,
  }) async {
    return WhatsAppSessionRecord(
      id: 2,
      sessionName: sessionName,
      status: 'disconnected',
      phoneNumber: phoneNumber,
      provider: provider,
    );
  }

  @override
  Future<WhatsAppTemplateRecord> createWhatsAppTemplate(
    WhatsAppTemplateDraft draft,
  ) async {
    template = draft;
    return WhatsAppTemplateRecord(
      id: 2,
      name: draft.name,
      code: draft.code,
      category: draft.category,
      messageBody: draft.messageBody,
    );
  }

  @override
  Future<void> deleteCoupon(int id) async {}

  @override
  Future<void> deleteQuotation(int id) async {}

  @override
  Future<void> deleteWhatsAppTemplate(int id) async {}

  @override
  Future<void> deleteWhatsAppSession(int sessionId, {bool force = false}) async {}

  @override
  Future<WhatsAppSessionRecord> syncWhatsAppSessionStatus(int sessionId) async {
    return WhatsAppSessionRecord(
      id: sessionId,
      sessionName: 'المتجر',
      status: 'connected',
      provider: 'wasender',
    );
  }

  @override
  Future<WhatsAppSessionRecord> disconnectWhatsAppSession(int sessionId) async {
    return WhatsAppSessionRecord(
      id: sessionId,
      sessionName: 'المتجر',
      status: 'disconnected',
    );
  }

  @override
  Future<WhatsAppConfigStatusRecord> whatsAppConfigStatus() async {
    return const WhatsAppConfigStatusRecord();
  }

  @override
  Future<List<WhatsAppTemplateRecord>> seedDefaultWhatsAppTemplates() async {
    return const [];
  }

  @override
  Future<List<WhatsAppOptOutRecord>> listWhatsAppOptOuts() async {
    return const [];
  }

  @override
  Future<WhatsAppOptOutRecord> addWhatsAppOptOut({
    required String phone,
    String? reason,
  }) async {
    return WhatsAppOptOutRecord(id: 1, phone: phone, reason: reason);
  }

  @override
  Future<void> deleteWhatsAppOptOut(int id) async {}

  @override
  Future<LoyaltyMutation> earnLoyalty({
    required int customerId,
    required double amountSpent,
    String? notes,
  }) async {
    return const LoyaltyMutation(balance: 3, message: 'تم', points: 1);
  }

  @override
  Future<WhatsAppCampaignRecord> launchWhatsAppCampaign(int id) async {
    launched = id;
    return const WhatsAppCampaignRecord(
      id: 6,
      name: 'ولاء',
      status: 'completed',
      messageBody: 'مرحبا',
      sentCount: 2,
      totalRecipients: 2,
    );
  }

  @override
  Future<List<Coupon>> listCoupons({String? search}) async {
    return const [
      Coupon(
        id: 1,
        code: 'SAVE10',
        discountType: 'percentage',
        discountValue: 10,
        minSpend: 50,
      ),
    ];
  }

  @override
  Future<List<PriceQuote>> listQuotations({String? search, String? status}) async {
    return const [
      PriceQuote(
        id: 4,
        quoteNumber: 'QUO-4',
        status: 'draft',
        totalAmount: 30,
        customerName: 'ليلى',
        items: [
          QuotationLine(productName: 'شاي', quantity: 2, unitPrice: 15, totalAmount: 30),
        ],
      ),
    ];
  }

  @override
  Future<List<WhatsAppCampaignRecord>> listWhatsAppCampaigns() async {
    return const [
      WhatsAppCampaignRecord(
        id: 6,
        name: 'ولاء',
        status: 'draft',
        messageBody: 'مرحبا',
        targetSegment: 'vip',
        totalRecipients: 2,
      ),
    ];
  }

  @override
  Future<List<WhatsAppLogRecord>> listWhatsAppLogs({String? search}) async {
    return const [
      WhatsAppLogRecord(
        id: 1,
        recipientPhone: '201000000000',
        status: 'sent',
        recipientName: 'ليلى',
        messageBody: 'أهلاً',
      ),
    ];
  }

  @override
  Future<List<WhatsAppSessionRecord>> listWhatsAppSessions() async {
    return const [
      WhatsAppSessionRecord(
        id: 1,
        sessionName: 'جلسة المتجر',
        status: 'disconnected',
        provider: 'baileys',
      ),
    ];
  }

  @override
  Future<List<WhatsAppTemplateRecord>> listWhatsAppTemplates() async {
    return const [
      WhatsAppTemplateRecord(
        id: 1,
        name: 'ترحيب',
        code: 'welcome',
        category: 'promo',
        messageBody: 'أهلاً {client_name}',
      ),
    ];
  }

  @override
  Future<LoyaltyBalance> loyaltyBalance(int customerId) async {
    loyaltyCustomer = customerId;
    return LoyaltyBalance(
      customerId: customerId,
      customerName: 'ليلى',
      points: 20,
      discountValue: 2,
    );
  }

  @override
  Future<List<LoyaltyEntry>> loyaltyHistory(int customerId) async {
    return const [
      LoyaltyEntry(id: 1, type: 'earn', pointsEarned: 2, balanceAfter: 20, notes: 'فاتورة'),
    ];
  }

  @override
  Future<CouponRedemption> redeemCoupon({
    required String code,
    double? subtotal,
  }) async {
    return const CouponRedemption(timesUsed: 1, message: 'تم');
  }

  @override
  Future<LoyaltyMutation> redeemLoyalty({
    required int customerId,
    required int points,
    String? notes,
  }) async {
    return LoyaltyMutation(balance: 10, message: 'تم', points: points, discount: 1);
  }

  @override
  Future<WhatsAppLogRecord> sendWhatsAppMessage({
    required String phone,
    required String message,
    String? recipientName,
    int? sessionId,
  }) async {
    return WhatsAppLogRecord(
      id: 2,
      recipientPhone: phone,
      status: 'sent',
      messageBody: message,
    );
  }

  @override
  Future<Coupon> updateCoupon(int id, CouponDraft draft) async {
    return Coupon(
      id: id,
      code: draft.code,
      discountType: draft.discountType,
      discountValue: draft.discountValue,
      isActive: draft.isActive,
    );
  }

  @override
  Future<PriceQuote> updateQuotationStatus(int id, String status) async {
    return PriceQuote(
      id: id,
      quoteNumber: 'QUO-4',
      status: status,
      totalAmount: 30,
    );
  }

  @override
  Future<CouponCheck> validateCoupon({
    required String code,
    required double subtotal,
  }) async {
    checkedCode = code;
    return CouponCheck(valid: true, discount: 8, message: 'تم', code: code);
  }

  @override
  Future<WhatsAppQr> whatsAppQr(int sessionId) async {
    return WhatsAppQr(sessionId: sessionId, status: 'qr', qrCode: 'QR-1');
  }

  @override
  Future<WhatsAppStats> whatsAppStats() async {
    return const WhatsAppStats(totalMessages: 4, activeSessions: 1, deliveredCount: 3);
  }
}

Future<void> _pump(WidgetTester tester, Widget child, {ThemeData? theme}) async {
  tester.view.physicalSize = const Size(1400, 1600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      theme: theme ?? buildMuqtarenTheme(),
      darkTheme: buildMuqtarenDarkTheme(),
      home: Scaffold(body: child),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('marketing section creates a promotion and checks a coupon', (
    tester,
  ) async {
    final promos = _Promos();
    final marketing = _Marketing();
    await _pump(
      tester,
      MarketingSection(
        session: _session,
        promotions: promos,
        marketing: marketing,
      ),
    );
    expect(find.text('رمضان'), findsOneWidget);

    await tester.enterText(find.widgetWithText(TextField, 'اسم العرض'), 'عيد');
    await tester.ensureVisible(find.text('إنشاء عرض'));
    await tester.tap(find.text('إنشاء عرض'));
    await tester.pumpAndSettle();
    expect(promos.created?.name, 'عيد');
    expect(promos.created?.type, 'percentage');

    await tester.enterText(find.widgetWithText(TextField, 'رقم الصنف للاحتساب'), '5');
    await tester.enterText(find.widgetWithText(TextField, 'سعر الاحتساب'), '20');
    await tester.ensureVisible(find.text('احتساب العرض'));
    await tester.tap(find.text('احتساب العرض'));
    await tester.pumpAndSettle();
    expect(promos.evaluated, 1);
    expect(find.textContaining('18.00'), findsOneWidget);

    await tester.tap(find.widgetWithText(Tab, 'الكوبونات'));
    await tester.pumpAndSettle();
    expect(find.text('SAVE10'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextField, 'كود للتحقق'), 'SAVE10');
    await tester.ensureVisible(find.text('تحقق من الكوبون'));
    await tester.tap(find.text('تحقق من الكوبون'));
    await tester.pumpAndSettle();
    expect(marketing.checkedCode, 'SAVE10');
    expect(find.textContaining('8.00'), findsOneWidget);
  });

  testWidgets('loyalty, quotations, and WhatsApp flows are reachable', (
    tester,
  ) async {
    final marketing = _Marketing();
    await _pump(
      tester,
      MarketingSection(
        session: _session,
        promotions: _Promos(),
        marketing: marketing,
      ),
      theme: buildMuqtarenDarkTheme(),
    );

    await tester.tap(find.widgetWithText(Tab, 'الولاء'));
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextField, 'رقم العميل'), '4');
    await tester.tap(find.text('عرض الرصيد'));
    await tester.pumpAndSettle();
    expect(marketing.loyaltyCustomer, 4);
    expect(find.textContaining('20 نقطة'), findsOneWidget);
    expect(find.textContaining('فاتورة'), findsOneWidget);

    await tester.tap(find.widgetWithText(Tab, 'عروض الأسعار'));
    await tester.pumpAndSettle();
    expect(find.text('QUO-4'), findsOneWidget);
    await tester.ensureVisible(find.text('تحويل لفاتورة'));
    await tester.tap(find.text('تحويل لفاتورة'));
    await tester.pumpAndSettle();
    expect(marketing.converted, 4);

    await tester.tap(find.widgetWithText(Tab, 'واتساب'));
    await tester.pumpAndSettle();
    expect(find.text('جلسة المتجر'), findsOneWidget);
    await tester.tap(find.widgetWithText(Tab, 'القوالب'));
    await tester.pumpAndSettle();
    expect(find.text('ترحيب'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextField, 'اسم القالب'), 'تذكير');
    await tester.enterText(find.widgetWithText(TextField, 'رمز القالب'), 'remind');
    await tester.enterText(find.widgetWithText(TextField, 'نص القالب'), 'تذكير دين');
    await tester.ensureVisible(find.text('إنشاء قالب'));
    await tester.tap(find.text('إنشاء قالب'));
    await tester.pumpAndSettle();
    expect(marketing.template?.code, 'remind');

    await tester.tap(find.widgetWithText(Tab, 'الحملات'));
    await tester.pumpAndSettle();
    expect(find.text('ولاء'), findsOneWidget);
    await tester.ensureVisible(find.text('إطلاق الحملة'));
    await tester.tap(find.text('إطلاق الحملة'));
    await tester.pumpAndSettle();
    expect(marketing.launched, 6);

    await tester.tap(find.widgetWithText(Tab, 'السجل'));
    await tester.pumpAndSettle();
    expect(find.text('201000000000'), findsOneWidget);
  });
}
