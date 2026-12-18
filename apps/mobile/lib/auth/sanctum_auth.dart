/// Sanctum login stub — real HTTP lands with Laravel session wiring.
class SanctumSession {
  const SanctumSession({
    required this.token,
    required this.tenantId,
    required this.userName,
    required this.userEmail,
  });

  final String token;
  final int tenantId;
  final String userName;
  final String userEmail;
}

class SanctumAuthStub {
  SanctumSession? _session;

  SanctumSession? get session => _session;
  bool get isAuthenticated => _session != null;

  /// Accepts any non-empty email/password and returns a stub bearer token.
  Future<SanctumSession> login({
    required String email,
    required String password,
    int tenantId = 1,
  }) async {
    await Future<void>.delayed(const Duration(milliseconds: 200));
    if (email.trim().isEmpty || password.isEmpty) {
      throw ArgumentError('البريد وكلمة المرور مطلوبان');
    }
    _session = SanctumSession(
      token: 'sanctum_stub_${email.hashCode.abs()}',
      tenantId: tenantId,
      userName: email.split('@').first,
      userEmail: email.trim(),
    );
    return _session!;
  }

  Future<void> logout() async {
    _session = null;
  }
}
