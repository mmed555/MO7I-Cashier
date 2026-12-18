import 'dart:convert';

import 'package:http/http.dart' as http;

/// Shared Sanctum + tenant HTTP helper for MO7I Laravel `/api` routes.
class Mo7iHttpClient {
  Mo7iHttpClient({
    required this.baseUrl,
    required this.token,
    required this.tenantId,
    http.Client? httpClient,
    this.timeout = const Duration(seconds: 12),
    this.guest = false,
  }) : _http = httpClient ?? http.Client();

  /// Unauthenticated client for public routes such as `POST /auth/login`.
  /// Omits `Authorization` and `X-Tenant-ID` so a missing bearer is not sent.
  factory Mo7iHttpClient.guest({
    required String baseUrl,
    http.Client? httpClient,
    Duration timeout = const Duration(seconds: 12),
  }) {
    return Mo7iHttpClient(
      baseUrl: baseUrl,
      token: '',
      tenantId: 0,
      httpClient: httpClient,
      timeout: timeout,
      guest: true,
    );
  }

  /// API root including `/api` (e.g. `http://127.0.0.1:8000/api`).
  final String baseUrl;
  final String token;
  final int tenantId;
  final Duration timeout;

  /// When true, [headers] stay anonymous (no bearer, no tenant header).
  final bool guest;
  final http.Client _http;

  Map<String, String> headers() {
    final value = <String, String>{
      'Accept': 'application/json',
      'Content-Type': 'application/json',
    };
    if (!guest) {
      value['Authorization'] = 'Bearer $token';
      value['X-Tenant-ID'] = '$tenantId';
    }
    return value;
  }

  Uri uri(String path, [Map<String, String>? query]) {
    final root = baseUrl.replaceAll(RegExp(r'/+$'), '');
    final normalized = path.startsWith('/') ? path : '/$path';
    return Uri.parse('$root$normalized').replace(queryParameters: query);
  }

  Future<http.Response> get(
    String path, {
    Map<String, String>? query,
  }) {
    return _http
        .get(uri(path, query), headers: headers())
        .timeout(timeout);
  }

  Future<Object?> getJson(
    String path, {
    Map<String, String>? query,
  }) async {
    final response = await get(path, query: query);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Mo7iApiException(
        statusCode: response.statusCode,
        message: 'HTTP ${response.statusCode}',
        body: response.body,
      );
    }
    if (response.body.isEmpty) return null;
    return jsonDecode(response.body);
  }

  /// JSON POST. Returns the raw response so callers can map 401/403 bodies.
  Future<http.Response> post(
    String path, {
    Object? jsonBody,
    Map<String, String>? query,
  }) {
    return _http
        .post(
          uri(path, query),
          headers: headers(),
          body: jsonBody == null ? null : jsonEncode(jsonBody),
        )
        .timeout(timeout);
  }
}

class Mo7iApiException implements Exception {
  Mo7iApiException({
    required this.statusCode,
    required this.message,
    this.body,
  });

  final int statusCode;
  final String message;
  final String? body;

  bool get isUnauthorized => statusCode == 401 || statusCode == 403;
  bool get isNotFound => statusCode == 404;

  @override
  String toString() => 'Mo7iApiException($statusCode): $message';
}
