import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:muqtaren_api/muqtaren_api.dart';
import 'package:test/test.dart';

http.Response jsonResponse(Object body, int status) {
  return http.Response.bytes(
    utf8.encode(jsonEncode(body)),
    status,
    headers: const {'content-type': 'application/json; charset=utf-8'},
  );
}

MuqtarenHttpClient clientFor(MockClient mock) {
  return MuqtarenHttpClient(
    baseUrl: 'http://127.0.0.1:8000/api',
    token: 'tok',
    tenantId: 7,
    httpClient: mock,
  );
}

void main() {
  test('promotion rules and loyalty mutation envelopes parse', () {
    expect(
      rulesForPromotionType('percentage', 10),
      {'discount_percentage': 10},
    );
    expect(
      rulesForPromotionType('fixed_amount', 5),
      {'discount_amount': 5},
    );

    final earned = LoyaltyMutation.fromEnvelope({
      'success': true,
      'message': 'تم',
      'new_balance': 12,
      'data': {'points_earned': 2, 'balance_after': 12, 'type': 'earn'},
    });
    expect(earned.balance, 12);
    expect(earned.points, 2);

    final redeemed = LoyaltyMutation.fromEnvelope({
      'success': true,
      'message': 'خصم',
      'discount_amount': 1.5,
      'points_redeemed': 15,
      'remaining_balance': 5,
      'record': {'balance_after': 5},
    });
    expect(redeemed.balance, 5);
    expect(redeemed.points, 15);
    expect(redeemed.discount, 1.5);

    final quote = PriceQuote.fromJson({
      'id': 4,
      'quote_number': 'QUO-4',
      'status': 'draft',
      'total_amount': '30.00',
      'customer_name': 'ليلى',
      'items': [
        {'product_name': 'شاي', 'quantity': 2, 'unit_price': 15, 'total_amount': 30},
      ],
    });
    expect(quote.quoteNumber, 'QUO-4');
    expect(quote.items.single.productName, 'شاي');
  });

  test('marketing writes use the existing Laravel routes', () async {
    final mock = MockClient((request) async {
      expect(request.headers['Authorization'], 'Bearer tok');
      expect(request.headers['X-Tenant-ID'], '7');
      final path = request.url.path;
      final method = request.method;

      if (path.endsWith('/promotions') && method == 'POST') {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['name'], 'رمضان');
        expect(body['rules_payload'], {'discount_percentage': 10.0});
        return jsonResponse({
          'success': true,
          'data': {
            'id': 3,
            'name': 'رمضان',
            'type': 'percentage',
            'is_active': true,
            'rules_payload': {'discount_percentage': 10},
          },
        }, 201);
      }
      if (path.endsWith('/promotions/9/toggle')) {
        return jsonResponse({
          'success': true,
          'data': {'id': 9, 'name': 'قديم', 'type': 'fixed_amount', 'is_active': false},
        }, 200);
      }
      if (path.endsWith('/promotions/evaluate')) {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['subtotal'], 40.0);
        return jsonResponse({
          'success': true,
          'cart_subtotal': 40,
          'total_discount': 4,
          'final_total': 36,
          'applied_promotions': [
            {'promotion_id': 3, 'discount': 4},
          ],
        }, 200);
      }
      if (path.endsWith('/coupons/validate')) {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        if (body['subtotal'] == 10) {
          return jsonResponse({
            'success': false,
            'valid': false,
            'discount': 0,
            'message': 'انتهت صلاحية هذا الكوبون',
          }, 422);
        }
        return jsonResponse({
          'success': true,
          'valid': true,
          'discount': 8,
          'code': 'SAVE10',
          'message': 'تم',
        }, 200);
      }
      if (path.endsWith('/coupons') && method == 'POST') {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['code'], 'SAVE10');
        expect(body['discount_type'], 'percentage');
        return jsonResponse({
          'success': true,
          'data': {
            'id': 1,
            'code': 'SAVE10',
            'discount_type': 'percentage',
            'discount_value': 10,
            'is_active': true,
          },
        }, 201);
      }
      if (path.endsWith('/loyalty/balance/4')) {
        return jsonResponse({
          'success': true,
          'customer_id': 4,
          'customer_name': 'ليلى',
          'loyalty_points': 20,
          'discount_value': 2,
          'spend_per_point': 10,
          'discount_per_point': 0.1,
        }, 200);
      }
      if (path.endsWith('/loyalty/adjust')) {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['points_change'], 5);
        expect(body['notes'], 'تصحيح');
        return jsonResponse({
          'success': true,
          'message': 'تم تعديل رصيد النقاط بنجاح',
          'new_balance': 25,
          'data': {'points_earned': 5, 'balance_after': 25, 'type': 'adjust'},
        }, 200);
      }
      if (path.endsWith('/quotations') && method == 'POST') {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['customer_name'], 'ليلى');
        expect((body['items'] as List).length, 1);
        return jsonResponse({
          'success': true,
          'data': {
            'id': 8,
            'quote_number': 'QUO-8',
            'status': 'draft',
            'total_amount': 30,
            'customer_name': 'ليلى',
            'items': [
              {'product_name': 'شاي', 'quantity': 2, 'unit_price': 15, 'total_amount': 30},
            ],
          },
        }, 201);
      }
      if (path.endsWith('/quotations/8/convert')) {
        return jsonResponse({
          'success': true,
          'data': {
            'quotation_id': 8,
            'quote_number': 'QUO-8',
            'sales_invoice_id': 21,
            'invoice_no': 'INV-21',
            'total_net': 30,
          },
        }, 200);
      }
      if (path.endsWith('/whatsapp/campaigns') && method == 'POST') {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['target_segment'], 'vip');
        return jsonResponse({
          'success': true,
          'data': {
            'id': 6,
            'name': 'ولاء',
            'status': 'draft',
            'message_body': 'مرحبا {client_name}',
            'target_segment': 'vip',
            'total_recipients': 2,
          },
        }, 201);
      }
      if (path.endsWith('/whatsapp/campaigns/6/launch')) {
        return jsonResponse({
          'success': true,
          'data': {
            'id': 6,
            'name': 'ولاء',
            'status': 'completed',
            'message_body': 'مرحبا',
            'sent_count': 2,
            'total_recipients': 2,
          },
        }, 200);
      }
      if (path.endsWith('/whatsapp/templates') && method == 'POST') {
        return jsonResponse({
          'success': true,
          'data': {
            'id': 2,
            'name': 'ترحيب',
            'code': 'welcome',
            'category': 'promo',
            'message_body': 'أهلاً',
            'is_active': true,
          },
        }, 201);
      }
      if (path.endsWith('/whatsapp/logs')) {
        return jsonResponse({
          'success': true,
          'data': [
            {
              'id': 1,
              'recipient_phone': '201000000000',
              'recipient_name': 'ليلى',
              'status': 'sent',
              'message_body': 'أهلاً',
              'message_type': 'custom',
            },
          ],
        }, 200);
      }
      return jsonResponse({'message': 'unexpected $method $path'}, 500);
    });

    final httpClient = clientFor(mock);
    final promotions = PromotionsClient(http: httpClient);
    final marketing = MarketingClient(http: httpClient);

    final created = await promotions.create(
      PromotionDraft(
        name: 'رمضان',
        type: 'percentage',
        rulesPayload: rulesForPromotionType('percentage', 10),
      ),
    );
    expect(created.name, 'رمضان');

    final toggled = await promotions.toggle(9);
    expect(toggled.isActive, isFalse);

    final evaluation = await promotions.evaluate(
      items: const [
        PromotionCartLine(productId: 5, quantity: 2, unitPrice: 20),
      ],
      subtotal: 40,
    );
    expect(evaluation.totalDiscount, 4);
    expect(evaluation.finalTotal, 36);
    expect(evaluation.applied, isNotEmpty);

    final coupon = await marketing.createCoupon(
      const CouponDraft(code: 'SAVE10', discountType: 'percentage', discountValue: 10),
    );
    expect(coupon.code, 'SAVE10');

    final valid = await marketing.validateCoupon(code: 'SAVE10', subtotal: 80);
    expect(valid.valid, isTrue);
    expect(valid.discount, 8);

    final expired = await marketing.validateCoupon(code: 'SAVE10', subtotal: 10);
    expect(expired.valid, isFalse);
    expect(expired.message, contains('صلاحية'));

    final balance = await marketing.loyaltyBalance(4);
    expect(balance.customerName, 'ليلى');
    expect(balance.points, 20);

    final adjusted = await marketing.adjustLoyalty(
      customerId: 4,
      pointsChange: 5,
      notes: 'تصحيح',
    );
    expect(adjusted.balance, 25);

    final quote = await marketing.createQuotation(
      const QuotationDraft(
        customerName: 'ليلى',
        items: [
          QuotationLine(productName: 'شاي', quantity: 2, unitPrice: 15),
        ],
      ),
    );
    expect(quote.quoteNumber, 'QUO-8');

    final conversion = await marketing.convertQuotation(8);
    expect(conversion.invoiceNo, 'INV-21');

    final campaign = await marketing.createWhatsAppCampaign(
      const WhatsAppCampaignDraft(
        name: 'ولاء',
        messageBody: 'مرحبا {client_name}',
        targetSegment: 'vip',
      ),
    );
    expect(campaign.totalRecipients, 2);
    final launched = await marketing.launchWhatsAppCampaign(6);
    expect(launched.status, 'completed');

    final template = await marketing.createWhatsAppTemplate(
      const WhatsAppTemplateDraft(
        name: 'ترحيب',
        code: 'welcome',
        category: 'promo',
        messageBody: 'أهلاً',
      ),
    );
    expect(template.code, 'welcome');

    final logs = await marketing.listWhatsAppLogs();
    expect(logs.single.recipientPhone, '201000000000');
  });
}
