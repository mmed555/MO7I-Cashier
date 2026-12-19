import 'auth_client.dart';
import 'sanctum_session.dart';
import 'session_store.dart';

/// Live Sanctum session: login, restore, and best-effort logout.
class SanctumAuthService {
  SanctumAuthService({required this._client, required this._store});

  final AuthClient _client;
  final SanctumSessionStore _store;

  SanctumSession? session;
  bool restored = false;

  bool get isAuthenticated => session != null;

  Future<void> restore() async {
    try {
      session = await _store.read();
    } catch (_) {
      session = null;
    }
    restored = true;
  }

  Future<SanctumSession> login({
    required String email,
    required String password,
  }) async {
    final next = await _client.login(email: email, password: password);
    await _store.write(next);
    session = next;
    restored = true;
    return next;
  }

  /// Stores the session from `POST /auth/verify-otp` the same way as [login].
  Future<SanctumSession> verifyOtp({
    required String email,
    required String otp,
  }) async {
    final next = await _client.verifyOtp(email: email, otp: otp);
    await _store.write(next);
    session = next;
    restored = true;
    return next;
  }

  /// Revokes the token when the network allows, then always clears local storage.
  Future<void> logout() async {
    final current = session;
    if (current != null) {
      try {
        await _client.logout(token: current.token, tenantId: current.tenantId);
      } catch (_) {}
    }
    try {
      await _store.clear();
    } catch (_) {}
    session = null;
  }
}
