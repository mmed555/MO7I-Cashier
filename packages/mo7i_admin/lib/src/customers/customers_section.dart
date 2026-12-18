import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import 'customer_dormant_page.dart';
import 'customer_dues_page.dart';
import 'customers_page.dart';

/// Customers directory, monthly dues, and dormant accounts.
class CustomersSection extends StatefulWidget {
  const CustomersSection({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.client,
    this.ledger,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final CustomersApi? client;
  final CustomersLedgerApi? ledger;

  @override
  State<CustomersSection> createState() => _CustomersSectionState();
}

class _CustomersSectionState extends State<CustomersSection> {
  late final CustomersApi _client;
  late final CustomersLedgerApi? _ledger;

  @override
  void initState() {
    super.initState();
    _client =
        widget.client ??
        CustomersClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _ledger =
        widget.ledger ??
        (_client is CustomersLedgerApi ? _client as CustomersLedgerApi : null);
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: DefaultTabController(
        length: 3,
        child: Column(
          children: [
            const TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              tabs: [
                Tab(text: 'الدليل'),
                Tab(text: 'المستحقات'),
                Tab(text: 'الخاملون'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  CustomersPage(
                    session: widget.session,
                    apiBaseUrl: widget.apiBaseUrl,
                    client: _client,
                    ledger: _ledger,
                  ),
                  CustomerDuesPage(api: _ledger),
                  CustomerDormantPage(api: _ledger),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
