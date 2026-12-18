/// Bearer session restored into merchant clients.
///
/// Shape matches the previous app-local stub: token, tenant, display name, email.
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
