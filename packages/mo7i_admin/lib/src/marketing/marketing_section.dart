import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import 'coupons_page.dart';
import 'loyalty_page.dart';
import 'promotions_admin_page.dart';
import 'quotations_page.dart';
import 'whatsapp_admin_page.dart';

/// العروض والتسويق والولاء: promotions, coupons, loyalty, quotations, WhatsApp.
class MarketingSection extends StatefulWidget {
  const MarketingSection({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.promotions,
    this.marketing,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final PromotionAdminApi? promotions;
  final MarketingApi? marketing;

  @override
  State<MarketingSection> createState() => _MarketingSectionState();
}

class _MarketingSectionState extends State<MarketingSection> {
  late final PromotionAdminApi _promotions;
  late final MarketingApi _marketing;

  @override
  void initState() {
    super.initState();
    _promotions = widget.promotions ??
        PromotionsClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _marketing = widget.marketing ??
        MarketingClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: DefaultTabController(
        length: 5,
        child: Column(
          children: [
            const TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              tabs: [
                Tab(text: 'العروض'),
                Tab(text: 'الكوبونات'),
                Tab(text: 'الولاء'),
                Tab(text: 'عروض الأسعار'),
                Tab(text: 'واتساب'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  PromotionsAdminPage(api: _promotions),
                  CouponsPage(api: _marketing),
                  LoyaltyPage(api: _marketing),
                  QuotationsPage(api: _marketing),
                  WhatsAppAdminPage(api: _marketing),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
