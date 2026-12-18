import '../catalog/mo7i_http.dart';
import '../json_helpers.dart';
import 'dashboard_summary.dart';

/// Report reads used by merchant admin screens.
abstract class ReportsApi {
  Future<DashboardSummary> dashboardSummary();
}

/// `GET /api/reports/dashboard-summary` (store_manager).
class ReportsClient implements ReportsApi {
  ReportsClient({required this.http});

  ReportsClient.fromSession({
    required String baseUrl,
    required String token,
    required int tenantId,
    Duration timeout = const Duration(seconds: 12),
  }) : http = Mo7iHttpClient(
          baseUrl: baseUrl,
          token: token,
          tenantId: tenantId,
          timeout: timeout,
        );

  final Mo7iHttpClient http;

  @override
  Future<DashboardSummary> dashboardSummary() async {
    final decoded = await http.getJson('/reports/dashboard-summary');
    final map = unwrapObject(decoded);
    if (map == null) {
      return const DashboardSummary();
    }
    return DashboardSummary.fromJson(map);
  }
}
