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
  }) : _http = httpClient ?? http.Client();

  /// API root including `/api` (e.g. `http://127.0.0.1:8000/api`).
  final String baseUrl;
  final String token;
  final int tenantId;
  final Duration timeout;
  final http.Client _http;

  Map<String, String> headers() => {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $token',
        'X-Tenant-ID': '$tenantId',
      };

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
