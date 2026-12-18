/// Typed failure from `POST /auth/login`, `/auth/verify-otp`, or `/auth/logout`.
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

/// Laravel returned `requires_otp: true` from login. Submit the code with
/// [AuthClient.verifyOtp]; this is not a stored session.
class AuthOtpRequired extends AuthFailure {
  const AuthOtpRequired({required super.message, this.channel, this.email});

  /// `email`, `whatsapp`, or `both` when the server sent `channel`.
  final String? channel;

  /// Address that must be resent with the code.
  final String? email;
}
