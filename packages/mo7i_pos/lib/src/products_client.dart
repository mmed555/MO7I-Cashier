import 'dart:convert';

import 'package:http/http.dart' as http;

import 'demo_catalog.dart';
import 'product.dart';
import 'tax.dart';

class ProductsLoadResult {
  const ProductsLoadResult({
    required this.products,
    required this.fromDemoCatalog,
    this.vatRatePercent,
    this.errorMessage,
  });

  final List<PosProduct> products;
  final bool fromDemoCatalog;
  final double? vatRatePercent;
  final String? errorMessage;
}

/// Fetches products from Laravel with Sanctum + X-Tenant-ID headers.
/// Falls back to [demoCatalogProducts] when the API is unreachable.
class ProductsClient {
  ProductsClient({
    required this.baseUrl,
    required this.token,
    required this.tenantId,
    http.Client? httpClient,
    this.timeout = const Duration(seconds: 8),
  }) : _http = httpClient ?? http.Client();

  /// API root including `/api` when used (e.g. `https://host/api` or `http://localhost:8000/api`).
  final String baseUrl;
  final String token;
  final int tenantId;
  final Duration timeout;
  final http.Client _http;

  Map<String, String> _headers() => {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $token',
        'X-Tenant-ID': '$tenantId',
      };

  Uri _uri(String path, [Map<String, String>? query]) {
    final root = baseUrl.replaceAll(RegExp(r'/+$'), '');
    final normalized = path.startsWith('/') ? path : '/$path';
    return Uri.parse('$root$normalized').replace(queryParameters: query);
  }

  Future<ProductsLoadResult> fetchProducts({String? search}) async {
    try {
      final query = <String, String>{'per_page': '500'};
      if (search != null && search.trim().isNotEmpty) {
        query['search'] = search.trim();
      }
      final response = await _http
          .get(_uri('/products', query), headers: _headers())
          .timeout(timeout);

      if (response.statusCode < 200 || response.statusCode >= 300) {
        return _demoFallback(
          search,
          'HTTP ${response.statusCode}',
        );
      }

      final decoded = jsonDecode(response.body);
      final products = _parseProductList(decoded);
      double? vat;
      try {
        vat = await fetchVatRate();
      } catch (_) {
        vat = null;
      }

      if (products.isEmpty && (search == null || search.trim().isEmpty)) {
        // Empty tenant catalog — still demoable.
        return ProductsLoadResult(
          products: filterDemoCatalog(search ?? ''),
          fromDemoCatalog: true,
          vatRatePercent: vat ?? kDefaultVatRatePercent,
          errorMessage: 'empty_catalog',
        );
      }

      return ProductsLoadResult(
        products: products,
        fromDemoCatalog: false,
        vatRatePercent: vat ?? kDefaultVatRatePercent,
      );
    } catch (e) {
      return _demoFallback(search, e.toString());
    }
  }

  /// `GET /settings` → `vat_rate` when available.
  Future<double?> fetchVatRate() async {
    final response = await _http
        .get(_uri('/settings'), headers: _headers())
        .timeout(timeout);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      return null;
    }
    final decoded = jsonDecode(response.body);
    if (decoded is! Map) return null;
    final map = Map<String, dynamic>.from(decoded);
    final data = map['data'];
    final source = data is Map ? Map<String, dynamic>.from(data) : map;
    final raw = source['vat_rate'] ?? source['vatRate'];
    if (raw == null) return null;
    if (raw is num) return raw.toDouble();
    return double.tryParse(raw.toString());
  }

  ProductsLoadResult _demoFallback(String? search, String error) {
    return ProductsLoadResult(
      products: filterDemoCatalog(search ?? ''),
      fromDemoCatalog: true,
      vatRatePercent: kDefaultVatRatePercent,
      errorMessage: error,
    );
  }
}

List<PosProduct> _parseProductList(Object? decoded) {
  final rows = <Object?>[];
  if (decoded is Map) {
    final map = Map<String, dynamic>.from(decoded);
    final data = map['data'];
    if (data is Map) {
      final inner = data['data'];
      if (inner is List) {
        rows.addAll(inner);
      }
    } else if (data is List) {
      rows.addAll(data);
    }
  } else if (decoded is List) {
    rows.addAll(decoded);
  }

  final products = <PosProduct>[];
  for (final row in rows) {
    if (row is Map<String, dynamic>) {
      products.add(PosProduct.fromJson(row));
    } else if (row is Map) {
      products.add(PosProduct.fromJson(Map<String, dynamic>.from(row)));
    }
  }
  return products;
}
