import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import 'digital_services_page.dart';
import 'held_invoices_page.dart';
import 'kds_page.dart';
import 'new_invoice_page.dart';
import 'price_checker_page.dart';
import 'returns_page.dart';
import 'sales_invoices_page.dart';
import 'shift_invoices_page.dart';

/// Sales and kitchen depth: invoices, returns, holds, shift, price check, KDS, digital.
class SalesSection extends StatefulWidget {
  const SalesSection({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.invoices,
    this.ops,
    this.kds,
    this.digital,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final SalesInvoicesApi? invoices;
  final SalesOpsApi? ops;
  final KdsApi? kds;
  final DigitalServicesApi? digital;

  @override
  State<SalesSection> createState() => _SalesSectionState();
}

class _SalesSectionState extends State<SalesSection> {
  late final SalesOpsApi _ops;
  late final KdsApi _kds;
  late final DigitalServicesApi _digital;

  @override
  void initState() {
    super.initState();
    _ops = widget.ops ??
        SalesOpsClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _kds = widget.kds ??
        KdsClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _digital = widget.digital ??
        DigitalServicesClient.fromSession(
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
        length: 8,
        child: Column(
          children: [
            const TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              tabs: [
                Tab(text: 'الفواتير'),
                Tab(text: 'فاتورة جديدة'),
                Tab(text: 'الوردية'),
                Tab(text: 'المعلقة'),
                Tab(text: 'المرتجعات'),
                Tab(text: 'فحص السعر'),
                Tab(text: 'المطبخ'),
                Tab(text: 'الخدمات'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  SalesInvoicesPage(
                    session: widget.session,
                    apiBaseUrl: widget.apiBaseUrl,
                    client: widget.invoices,
                  ),
                  NewInvoicePage(api: _ops),
                  ShiftInvoicesPage(api: _ops),
                  HeldInvoicesPage(api: _ops),
                  SalesReturnsPage(api: _ops),
                  PriceCheckerPage(api: _ops),
                  KdsPage(api: _kds),
                  DigitalServicesPage(api: _digital),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
