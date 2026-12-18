import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import '../catalog/mo7i_http.dart';
import '../json_helpers.dart';
import 'auth_failure.dart';
import 'sanctum_session.dart';

/// `POST /auth/login` and `POST /auth/logout` against a Laravel `/api` root.
class AuthClient {
  AuthClient({
    required this.baseUrl,
    http.Client? httpClient,
    this.timeout = const Duration(seconds: 12),
    this.deviceName = 'mo7i_merchant',
  }) : _http = httpClient ?? http.Client();

  /// API root including `/api` (e.g. `http://127.0.0.1:8000/api`).
  final String baseUrl;
  final Duration timeout;
  final String deviceName;
  final http.Client _http;

  Mo7iHttpClient _guest() {
    return Mo7iHttpClient.guest(
      baseUrl: baseUrl,
      httpClient: _http,
      timeout: timeout,
    );
  }

  Mo7iHttpClient _authed({required String token, required int tenantId}) {
    return Mo7iHttpClient(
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

    return _parseLogin(response);
  }

  /// Best-effort server revoke. Network failures surface as [AuthNetworkFailure];
  /// HTTP error statuses are ignored so the caller can still clear local storage.
  Future<void> logout({
    required String token,
    required int tenantId,
  }) async {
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

SanctumSession _parseLogin(http.Response response) {
  final raw = response.bodyBytes.isEmpty
      ? ''
      : utf8.decode(response.bodyBytes);
  Map<String, dynamic>? json;
  if (raw.isNotEmpty) {
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map) {
        json = Map<String, dynamic>.from(decoded);
      }
    } catch (_) {
      json = null;
    }
  }

  final serverMessage = _serverMessage(json);

  if (response.statusCode == 401) {
    throw AuthUnauthorized(
      message: serverMessage ?? 'بيانات الدخول غير صحيحة',
    );
  }
  if (response.statusCode == 403) {
    throw AuthForbidden(
      message: serverMessage ?? 'الحساب موقوف أو بانتظار التفعيل',
    );
  }
  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw AuthFailure(
      message: serverMessage ?? 'تعذر تسجيل الدخول',
      statusCode: response.statusCode,
    );
  }

  if (json != null && asBool(json['requires_otp'])) {
    throw const AuthOtpRequired(
      message:
          'التحقق بخطوتين غير مدعوم في تطبيق التاجر بعد. استخدم لوحة الويب أو عطّل المصادقة الثنائية.',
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

String? _serverMessage(Map<String, dynamic>? json) {
  final message = json?['message'];
  if (message is String && message.trim().isNotEmpty) {
    return message.trim();
  }
  return null;
}
