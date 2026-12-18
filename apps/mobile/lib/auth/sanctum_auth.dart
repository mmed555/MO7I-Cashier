import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:mo7i_api/auth.dart';

export 'package:mo7i_api/auth.dart'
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

const String kDefaultMo7iApiBase = String.fromEnvironment(
  'MO7I_API_BASE',
  defaultValue: 'http://127.0.0.1:8000/api',
);

/// Keychain / Keystore / libsecret backed session.
class SecureSanctumSessionStore implements SanctumSessionStore {
  SecureSanctumSessionStore({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage();

  static const tokenKey = 'mo7i.sanctum.token';
  static const tenantKey = 'mo7i.sanctum.tenant_id';
  static const nameKey = 'mo7i.sanctum.user_name';
  static const emailKey = 'mo7i.sanctum.user_email';

  final FlutterSecureStorage _storage;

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
    await _storage.write(key: tokenKey, value: session.token);
    await _storage.write(key: tenantKey, value: '${session.tenantId}');
    await _storage.write(key: nameKey, value: session.userName);
    await _storage.write(key: emailKey, value: session.userEmail);
  }

  @override
  Future<void> clear() async {
    await _storage.delete(key: tokenKey);
    await _storage.delete(key: tenantKey);
    await _storage.delete(key: nameKey);
    await _storage.delete(key: emailKey);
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
