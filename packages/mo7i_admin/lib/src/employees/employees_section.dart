import 'package:material_ui/material_ui.dart';
import 'package:mo7i_api/auth.dart';
import 'package:mo7i_api/mo7i_api.dart';

import 'advances_page.dart';
import 'attendance_page.dart';
import 'employees_page.dart';
import 'payroll_page.dart';

/// Employee directory plus attendance, advances, and payroll.
class EmployeesSection extends StatefulWidget {
  const EmployeesSection({
    super.key,
    required this.session,
    this.apiBaseUrl = const String.fromEnvironment(
      'MO7I_API_BASE',
      defaultValue: 'http://127.0.0.1:8000/api',
    ),
    this.employees,
    this.hr,
    this.loadSafes,
  });

  final SanctumSession session;
  final String apiBaseUrl;
  final EmployeesApi? employees;
  final HrApi? hr;
  final Future<List<TreasurySafe>> Function()? loadSafes;

  @override
  State<EmployeesSection> createState() => _EmployeesSectionState();
}

class _EmployeesSectionState extends State<EmployeesSection> {
  late final EmployeesApi _employees;
  late final HrApi _hr;
  late final Future<List<TreasurySafe>> Function() _loadSafes;

  @override
  void initState() {
    super.initState();
    _employees =
        widget.employees ??
        EmployeesClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _hr =
        widget.hr ??
        HrClient.fromSession(
          baseUrl: widget.apiBaseUrl,
          token: widget.session.token,
          tenantId: widget.session.tenantId,
        );
    _loadSafes =
        widget.loadSafes ??
        () async {
          final treasury = TreasuryClient.fromSession(
            baseUrl: widget.apiBaseUrl,
            token: widget.session.token,
            tenantId: widget.session.tenantId,
          );
          final result = await treasury.listSafes();
          return result.safes;
        };
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: DefaultTabController(
        length: 4,
        child: Column(
          children: [
            const TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              tabs: [
                Tab(text: 'الدليل'),
                Tab(text: 'الحضور'),
                Tab(text: 'السلف'),
                Tab(text: 'الرواتب'),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  EmployeesPage(
                    session: widget.session,
                    apiBaseUrl: widget.apiBaseUrl,
                    client: _employees,
                  ),
                  AttendancePage(api: _hr, employees: _employees),
                  AdvancesPage(
                    api: _hr,
                    employees: _employees,
                    loadSafes: _loadSafes,
                  ),
                  PayrollPage(api: _hr, loadSafes: _loadSafes),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
