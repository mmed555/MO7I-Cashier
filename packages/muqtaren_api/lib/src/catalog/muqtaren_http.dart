import 'dart:convert';

import 'package:http/http.dart' as http;

/// Shared Sanctum + tenant HTTP helper for MUQTAREN Cashier Laravel `/api` routes.
class MuqtarenHttpClient {
  MuqtarenHttpClient({
    required this.baseUrl,
    required this.token,
    required this.tenantId,
    http.Client? httpClient,
    this.timeout = const Duration(seconds: 12),
    this.guest = false,
  }) : _http = httpClient ?? http.Client();

  /// Unauthenticated client for public routes such as `POST /auth/login`.
  /// Omits `Authorization` and `X-Tenant-ID` so a missing bearer is not sent.
  factory MuqtarenHttpClient.guest({
    required String baseUrl,
    http.Client? httpClient,
    Duration timeout = const Duration(seconds: 12),
  }) {
    return MuqtarenHttpClient(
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

  Future<http.Response> get(String path, {Map<String, String>? query}) {
    return _http.get(uri(path, query), headers: headers()).timeout(timeout);
  }

  Future<Object?> getJson(String path, {Map<String, String>? query}) async {
    final response = await get(path, query: query);
    return decode(response);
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

  Future<http.Response> put(
    String path, {
    Object? jsonBody,
    Map<String, String>? query,
  }) {
    return _http
        .put(
          uri(path, query),
          headers: headers(),
          body: jsonBody == null ? null : jsonEncode(jsonBody),
        )
        .timeout(timeout);
  }

  Future<http.Response> delete(
    String path, {
    Object? jsonBody,
    Map<String, String>? query,
  }) {
    return _http
        .delete(
          uri(path, query),
          headers: headers(),
          body: jsonBody == null ? null : jsonEncode(jsonBody),
        )
        .timeout(timeout);
  }

  /// JSON write that throws [MuqtarenApiException] and returns the decoded body.
  Future<Object?> sendJson(
    String method,
    String path, {
    Object? jsonBody,
    Map<String, String>? query,
  }) async {
    final http.Response response;
    switch (method) {
      case 'POST':
        response = await post(path, jsonBody: jsonBody, query: query);
      case 'PUT':
        response = await put(path, jsonBody: jsonBody, query: query);
      case 'DELETE':
        response = await delete(path, jsonBody: jsonBody, query: query);
      default:
        throw ArgumentError('Unsupported method $method');
    }
    return decode(response);
  }

  /// Multipart POST. Drops the JSON content type so the zip boundary is set.
  Future<Object?> postMultipart(
    String path, {
    Map<String, String> fields = const {},
    required String fileField,
    required String filename,
    required List<int> bytes,
    http.MediaType? contentType,
    List<MuqtarenUploadPart> extraFiles = const [],
    Duration? timeout,
  }) {
    return postFiles(
      path,
      fields: fields,
      files: [
        MuqtarenUploadPart(
          field: fileField,
          filename: filename,
          bytes: bytes,
          contentType: contentType,
        ),
        ...extraFiles,
      ],
      timeout: timeout,
    );
  }

  /// Multipart POST with one or more files. Used by bulk media (ZIP and/or CSV).
  Future<Object?> postFiles(
    String path, {
    Map<String, String> fields = const {},
    required List<MuqtarenUploadPart> files,
    Duration? timeout,
  }) async {
    if (files.isEmpty) {
      throw ArgumentError('Multipart request needs a file');
    }
    final request = http.MultipartRequest('POST', uri(path));
    request.headers.addAll(headers()..remove('Content-Type'));
    request.fields.addAll(fields);
    for (final file in files) {
      request.files.add(
        http.MultipartFile.fromBytes(
          file.field,
          file.bytes,
          filename: file.filename,
          contentType: file.contentType,
        ),
      );
    }
    final streamed = await _http.send(request).timeout(timeout ?? this.timeout);
    final response = await http.Response.fromStream(streamed);
    return decode(response);
  }

  /// Decodes a Laravel JSON response. Prefers `errors` then `message`.
  Object? decode(http.Response response) {
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw MuqtarenApiException(
        statusCode: response.statusCode,
        message: messageFromBody(response.body, response.statusCode),
        body: response.body,
      );
    }
    if (response.body.isEmpty) return null;
    return jsonDecode(response.body);
  }
}

String messageFromBody(String body, int statusCode) {
  try {
    final decoded = jsonDecode(body);
    if (decoded is Map) {
      final errors = decoded['errors'];
      if (errors is Map && errors.isNotEmpty) {
        final first = errors.values.first;
        if (first is List && first.isNotEmpty) {
          return first.first.toString();
        }
        if (first != null) return first.toString();
      }
      final message = decoded['message']?.toString();
      if (message != null && message.isNotEmpty) return message;
    }
  } catch (_) {
    // Non-JSON error bodies fall through to the status line.
  }
  return 'HTTP $statusCode';
}

/// One part of a multipart upload (`zip_file`, `csv_file`, theme package, …).
class MuqtarenUploadPart {
  const MuqtarenUploadPart({
    required this.field,
    required this.filename,
    required this.bytes,
    this.contentType,
  });

  final String field;
  final String filename;
  final List<int> bytes;
  final http.MediaType? contentType;
}

class MuqtarenApiException implements Exception {
  MuqtarenApiException({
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
  String toString() => 'MuqtarenApiException($statusCode): $message';
}
