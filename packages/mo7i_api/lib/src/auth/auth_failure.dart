/// Typed failure from `POST /auth/login` or `/auth/logout`.
class AuthFailure implements Exception {
  const AuthFailure({required this.message, this.statusCode});

  final String message;
  final int? statusCode;

  @override
  String toString() => message;
}

class AuthUnauthorized extends AuthFailure {
  const AuthUnauthorized({required super.message}) : super(statusCode: 401);
}

class AuthForbidden extends AuthFailure {
  const AuthForbidden({required super.message}) : super(statusCode: 403);
}

class AuthNetworkFailure extends AuthFailure {
  const AuthNetworkFailure({required super.message});
}

/// Laravel returned `requires_otp: true`. Merchant clients do not complete 2FA.
class AuthOtpRequired extends AuthFailure {
  const AuthOtpRequired({required super.message});
}
