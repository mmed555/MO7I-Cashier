import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import 'new_ticket_page.dart';
import 'tickets_page.dart';
import 'warranty_page.dart';

/// صيانة والضمان: tickets, intake, and warranty checks.
class MaintenanceSection extends StatefulWidget {
  const MaintenanceSection({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.api,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final MaintenanceApi? api;

  @override
  State<MaintenanceSection> createState() => _MaintenanceSectionState();
}

class _MaintenanceSectionState extends State<MaintenanceSection> {
  late final MaintenanceApi _api;

  @override
  void initState() {
    super.initState();
    _api =
        widget.api ??
        MaintenanceClient.fromSession(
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
        length: 3,
        child: Column(
          children: [
            const TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              tabs: [
                Tab(text: 'تذاكر الصيانة'),
                Tab(text: 'استلام جهاز'),
                Tab(text: 'الضمان'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  TicketsPage(api: _api),
                  NewTicketPage(api: _api),
                  WarrantyPage(api: _api),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
