import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';
import 'auth_failure.dart';
import 'sanctum_session.dart';

/// `POST /auth/login`, `POST /auth/verify-otp`, and `POST /auth/logout`.
class AuthClient {
  AuthClient({
    required this.baseUrl,
    http.Client? httpClient,
    this.timeout = const Duration(seconds: 12),
    this.deviceName = 'muqtaren_merchant',
  }) : _http = httpClient ?? http.Client();

  /// API root including `/api` (e.g. `http://127.0.0.1:8000/api`).
  final String baseUrl;
  final Duration timeout;
  final String deviceName;
  final http.Client _http;

  MuqtarenHttpClient _guest() {
    return MuqtarenHttpClient.guest(
      baseUrl: baseUrl,
      httpClient: _http,
      timeout: timeout,
    );
  }

  MuqtarenHttpClient _authed({required String token, required int tenantId}) {
    return MuqtarenHttpClient(
      baseUrl: baseUrl,
      token: token,
      tenantId: tenantId,
      httpClient: _http,
      timeout: timeout,
    );
  }

  Future<SanctumSession> login({
    required String email,
    required String password,
  }) async {
    final trimmed = email.trim();
    if (trimmed.isEmpty || password.isEmpty) {
      throw const AuthFailure(message: 'البريد وكلمة المرور مطلوبان');
    }

    final http.Response response;
    try {
      response = await _guest().post(
        '/auth/login',
        jsonBody: {
          'email': trimmed,
          'password': password,
          'device_name': deviceName,
        },
      );
    } on TimeoutException {
      throw const AuthNetworkFailure(message: 'انتهت مهلة الاتصال بالخادم');
    } on AuthFailure {
      rethrow;
    } catch (_) {
      throw const AuthNetworkFailure(message: 'تعذر الاتصال بالخادم');
    }

    return _parseLogin(response, email: trimmed);
  }

  /// Completes a login that returned `requires_otp`. Same session JSON as login.
  Future<SanctumSession> verifyOtp({
    required String email,
    required String otp,
  }) async {
    final trimmed = email.trim();
    final code = otp.trim();
    if (trimmed.isEmpty) {
      throw const AuthFailure(message: 'البريد الإلكتروني مطلوب');
    }
    if (!RegExp(r'^\d{6}$').hasMatch(code)) {
      throw const AuthFailure(message: 'أدخل رمز التحقق المكوّن من 6 أرقام');
    }

    final http.Response response;
    try {
      response = await _guest().post(
        '/auth/verify-otp',
        jsonBody: {'email': trimmed, 'otp': code, 'device_name': deviceName},
      );
    } on TimeoutException {
      throw const AuthNetworkFailure(message: 'انتهت مهلة الاتصال بالخادم');
    } on AuthFailure {
      rethrow;
    } catch (_) {
      throw const AuthNetworkFailure(message: 'تعذر الاتصال بالخادم');
    }

    return _parseSession(
      response,
      unauthorizedFallback: 'الرمز غير صحيح أو منتهي الصلاحية',
      failureFallback: 'تعذر التحقق من الرمز',
    );
  }

  /// Best-effort server revoke. Network failures surface as [AuthNetworkFailure];
  /// HTTP error statuses are ignored so the caller can still clear local storage.
  Future<void> logout({required String token, required int tenantId}) async {
    try {
      await _authed(token: token, tenantId: tenantId).post('/auth/logout');
    } on TimeoutException {
      throw const AuthNetworkFailure(message: 'انتهت مهلة الاتصال بالخادم');
    } catch (e) {
      if (e is AuthFailure) rethrow;
      throw const AuthNetworkFailure(message: 'تعذر الاتصال بالخادم');
    }
  }
}

SanctumSession _parseLogin(http.Response response, {required String email}) {
  final json = _decodeBody(response);
  final serverMessage = _serverMessage(json);
  if (response.statusCode >= 200 &&
      response.statusCode < 300 &&
      json != null &&
      asBool(json['requires_otp'])) {
    final channel = json['channel']?.toString().trim();
    throw AuthOtpRequired(
      message: serverMessage ?? 'تم إرسال رمز التحقق',
      channel: (channel == null || channel.isEmpty) ? null : channel,
      email: email,
    );
  }
  return _parseSession(response);
}

SanctumSession _parseSession(
  http.Response response, {
  String unauthorizedFallback = 'بيانات الدخول غير صحيحة',
  String failureFallback = 'تعذر تسجيل الدخول',
}) {
  final json = _decodeBody(response);
  final serverMessage = _serverMessage(json);

  if (response.statusCode == 401) {
    throw AuthUnauthorized(message: serverMessage ?? unauthorizedFallback);
  }
  if (response.statusCode == 403) {
    throw AuthForbidden(
      message: serverMessage ?? 'الحساب موقوف أو بانتظار التفعيل',
    );
  }
  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw AuthFailure(
      message: serverMessage ?? failureFallback,
      statusCode: response.statusCode,
    );
  }

  final token = json?['token']?.toString() ?? '';
  if (json == null || token.isEmpty) {
    throw AuthFailure(
      message: 'استجابة الدخول غير مفهومة',
      statusCode: response.statusCode,
    );
  }

  final userRaw = json['user'];
  final user = userRaw is Map
      ? Map<String, dynamic>.from(userRaw)
      : const <String, dynamic>{};
  final tenantRaw = json['tenant'];
  final tenant = tenantRaw is Map ? Map<String, dynamic>.from(tenantRaw) : null;
  final tenantId = asInt(tenant?['id']) ?? asInt(user['tenant_id']);
  if (tenantId == null) {
    throw AuthFailure(
      message: 'الحساب غير مرتبط بمتجر',
      statusCode: response.statusCode,
    );
  }

  final email = user['email']?.toString() ?? '';
  final rawName = user['name']?.toString().trim() ?? '';
  final userName = rawName.isNotEmpty
      ? rawName
      : (email.contains('@') ? email.split('@').first : email);

  return SanctumSession(
    token: token,
    tenantId: tenantId,
    userName: userName,
    userEmail: email,
  );
}

Map<String, dynamic>? _decodeBody(http.Response response) {
  final raw = response.bodyBytes.isEmpty ? '' : utf8.decode(response.bodyBytes);
  if (raw.isEmpty) return null;
  try {
    final decoded = jsonDecode(raw);
    if (decoded is Map) return Map<String, dynamic>.from(decoded);
  } catch (_) {}
  return null;
}

String? _serverMessage(Map<String, dynamic>? json) {
  final message = json?['message'];
  if (message is String && message.trim().isNotEmpty) {
    return message.trim();
  }
  return null;
}
