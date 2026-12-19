import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';
import 'safe.dart';

class TreasurySafesResult {
  const TreasurySafesResult({
    required this.safes,
    required this.total,
  });

  final List<TreasurySafe> safes;
  final int total;
}

/// Treasury overview reads used by merchant admin screens.
abstract class TreasuryApi {
  Future<TreasuryDashboard> dashboard();
  Future<TreasurySafesResult> listSafes();
}

/// `GET /api/treasury/dashboard` and `GET /api/treasury/safes`.
class TreasuryClient implements TreasuryApi {
  TreasuryClient({required this.http});

  TreasuryClient.fromSession({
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

  List<TreasurySafe> _parseSafes(Object? raw) {
    final rows = <Map<String, dynamic>>[];
    if (raw is List) {
      for (final item in raw) {
        if (item is Map<String, dynamic>) {
          rows.add(item);
        } else if (item is Map) {
          rows.add(Map<String, dynamic>.from(item));
        }
      }
    } else {
      rows.addAll(unwrapObjectList(raw));
    }
    return rows.map(TreasurySafe.fromJson).toList();
  }

  @override
  Future<TreasuryDashboard> dashboard() async {
    final decoded = await http.getJson('/treasury/dashboard');
    if (decoded is! Map) {
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed treasury dashboard payload',
      );
    }
    final map = Map<String, dynamic>.from(decoded);
    final data = map['data'];
    if (data is! Map) {
      throw MuqtarenApiException(
        statusCode: 500,
        message: 'Malformed treasury dashboard data',
      );
    }
    final dataMap = Map<String, dynamic>.from(data);
    final summaryRaw = dataMap['summary'];
    final summary = summaryRaw is Map
        ? TreasurySummary.fromJson(Map<String, dynamic>.from(summaryRaw))
        : const TreasurySummary();
    final safes = _parseSafes(dataMap['safes']);
    return TreasuryDashboard(summary: summary, safes: safes);
  }

  @override
  Future<TreasurySafesResult> listSafes() async {
    final decoded = await http.getJson('/treasury/safes');
    final safes = _parseSafes(
      decoded is Map ? decoded['data'] : decoded,
    );
    return TreasurySafesResult(safes: safes, total: safes.length);
  }
}
