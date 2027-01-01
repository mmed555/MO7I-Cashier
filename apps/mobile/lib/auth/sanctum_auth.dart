import 'package:flutter/services.dart' show MissingPluginException;
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:muqtaren_api/auth.dart';
import 'package:muqtaren_sync/muqtaren_sync.dart';
import 'package:path_provider/path_provider.dart';

export 'package:muqtaren_api/muqtaren_api.dart' show kDefaultMuqtarenApiBase, kMuqtarenProductionApiBase;

export 'package:muqtaren_api/auth.dart'
    show
        AuthClient,
        AuthFailure,
        AuthForbidden,
        AuthNetworkFailure,
        AuthOtpRequired,
        AuthUnauthorized,
        MemorySanctumSessionStore,
        SanctumAuthService,
        SanctumSession,
        SanctumSessionStore;

/// Removes local offline SQLite sync databases (and `-wal`/`-shm`/`-journal`
/// sidecars) on logout or tenant switch so cached sales/customer data is not
/// left behind on shared devices (MO7I-SEC-030).
Future<void> wipeLocalSyncDatabases({int? tenantId}) async {
  try {
    final docs = await getApplicationDocumentsDirectory();
    await DriftSyncStorageAdapter.wipeTenantDatabasesInDirectory(
      docs.path,
      tenantId: tenantId,
    );
  } on MissingPluginException {
    // Headless widget tests may not register path_provider.
  }
}

/// Keychain / Keystore / libsecret backed session.
class SecureSanctumSessionStore implements SanctumSessionStore {
  SecureSanctumSessionStore({
    FlutterSecureStorage? storage,
    Future<void> Function(int? tenantId)? onClearLocalData,
  })  : _storage = storage ?? const FlutterSecureStorage(),
        _onClearLocalData = onClearLocalData;

  static const tokenKey = 'mo7i.sanctum.token';
  static const tenantKey = 'mo7i.sanctum.tenant_id';
  static const nameKey = 'mo7i.sanctum.user_name';
  static const emailKey = 'mo7i.sanctum.user_email';

  final FlutterSecureStorage _storage;
  final Future<void> Function(int? tenantId)? _onClearLocalData;

  @override
  Future<SanctumSession?> read() async {
    final token = await _storage.read(key: tokenKey);
    final tenantRaw = await _storage.read(key: tenantKey);
    if (token == null || token.isEmpty || tenantRaw == null) return null;
    final tenantId = int.tryParse(tenantRaw);
    if (tenantId == null) return null;
    final name = await _storage.read(key: nameKey);
    final email = await _storage.read(key: emailKey);
    return SanctumSession(
      token: token,
      tenantId: tenantId,
      userName: name ?? '',
      userEmail: email ?? '',
    );
  }

  @override
  Future<void> write(SanctumSession session) async {
    final previousTenantRaw = await _storage.read(key: tenantKey);
    final previousTenantId =
        previousTenantRaw == null ? null : int.tryParse(previousTenantRaw);
    if (previousTenantId != null && previousTenantId != session.tenantId) {
      await _wipeLocalData(previousTenantId);
    }
    await _storage.write(key: tokenKey, value: session.token);
    await _storage.write(key: tenantKey, value: '${session.tenantId}');
    await _storage.write(key: nameKey, value: session.userName);
    await _storage.write(key: emailKey, value: session.userEmail);
  }

  @override
  Future<void> clear() async {
    final tenantRaw = await _storage.read(key: tenantKey);
    final tenantId = tenantRaw == null ? null : int.tryParse(tenantRaw);
    await _storage.delete(key: tokenKey);
    await _storage.delete(key: tenantKey);
    await _storage.delete(key: nameKey);
    await _storage.delete(key: emailKey);
    await _wipeLocalData(tenantId);
  }

  Future<void> _wipeLocalData(int? tenantId) async {
    final callback = _onClearLocalData;
    if (callback != null) {
      await callback(tenantId);
      return;
    }
    await wipeLocalSyncDatabases(tenantId: tenantId);
  }
}

SanctumAuthService createMerchantAuth({
  required String baseUrl,
  required String deviceName,
  SanctumSessionStore? store,
  AuthClient? client,
}) {
  return SanctumAuthService(
    client: client ?? AuthClient(baseUrl: baseUrl, deviceName: deviceName),
    store: store ?? SecureSanctumSessionStore(),
  );
}
