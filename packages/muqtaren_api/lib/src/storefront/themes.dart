import 'dart:convert';

import 'package:http/http.dart' as net;

import '../catalog/muqtaren_http.dart';
import '../json_helpers.dart';

Map<String, dynamic> _top(Object? decoded) {
  if (decoded is Map<String, dynamic>) return decoded;
  if (decoded is Map) return Map<String, dynamic>.from(decoded);
  return {};
}

Map<String, dynamic> _requireMap(Object? decoded, String message) {
  final map = unwrapObject(decoded);
  if (map == null) {
    throw MuqtarenApiException(statusCode: 500, message: message);
  }
  return map;
}

Map<String, dynamic> _jsonMap(Object? raw) {
  if (raw is Map<String, dynamic>) return Map<String, dynamic>.from(raw);
  if (raw is Map) return Map<String, dynamic>.from(raw);
  if (raw is String && raw.trim().isNotEmpty) {
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map) return Map<String, dynamic>.from(decoded);
    } catch (_) {
      return {};
    }
  }
  return {};
}

String? _text(Object? value) {
  if (value == null) return null;
  final text = value.toString().trim();
  return text.isEmpty ? null : text;
}

/// Basename of a tenant theme zip. Rejects paths that are not a `.zip` file.
String themePackageFilename(String path) {
  final normalized = path.trim().replaceAll('\\', '/');
  final parts = normalized.split('/');
  if (parts.any((part) => part == '..')) {
    throw MuqtarenApiException(statusCode: 422, message: 'اختر ملف zip');
  }
  final name = parts.last.trim();
  if (name.isEmpty ||
      name == '.' ||
      name == '..' ||
      !name.toLowerCase().endsWith('.zip')) {
    throw MuqtarenApiException(statusCode: 422, message: 'اختر ملف zip');
  }
  return name;
}

String storefrontPricingLabel(String model) {
  return switch (model) {
    'free' => 'مجاني',
    'one_time' => 'شراء لمرة واحدة',
    'subscription' => 'اشتراك شهري',
    'custom' => 'حزمة خاصة',
    _ => model,
  };
}

Map<String, dynamic> cloneThemeOverrides(Map<String, dynamic> overrides) {
  if (overrides.isEmpty) return {};
  final decoded = jsonDecode(jsonEncode(overrides));
  if (decoded is Map<String, dynamic>) return decoded;
  if (decoded is Map) return Map<String, dynamic>.from(decoded);
  return {};
}

String storefrontThemeAccent(Map<String, dynamic> overrides) {
  final theme = overrides['theme'];
  if (theme is Map && theme['accent'] != null) {
    return theme['accent'].toString();
  }
  return '';
}

String storefrontThemeAnnouncement(Map<String, dynamic> overrides) {
  final settings = overrides['settings'];
  if (settings is Map && settings['announcement'] != null) {
    return settings['announcement'].toString();
  }
  return '';
}

bool storefrontThemeShowAnnouncement(Map<String, dynamic> overrides) {
  final settings = overrides['settings'];
  if (settings is! Map) return false;
  return asBool(settings['show_announcement']);
}

/// Merges the editor fields into a draft without dropping unknown keys.
Map<String, dynamic> mergeStorefrontThemeDraft(
  Map<String, dynamic> overrides, {
  String? accent,
  String? announcement,
  bool? showAnnouncement,
}) {
  final next = cloneThemeOverrides(overrides);
  if (accent != null) {
    final theme = next['theme'] is Map
        ? Map<String, dynamic>.from(next['theme'] as Map)
        : <String, dynamic>{};
    final trimmed = accent.trim();
    if (trimmed.isEmpty) {
      theme.remove('accent');
    } else {
      theme['accent'] = trimmed;
    }
    if (theme.isEmpty) {
      next.remove('theme');
    } else {
      next['theme'] = theme;
    }
  }
  if (announcement != null || showAnnouncement != null) {
    final settings = next['settings'] is Map
        ? Map<String, dynamic>.from(next['settings'] as Map)
        : <String, dynamic>{};
    if (announcement != null) {
      final trimmed = announcement.trim();
      if (trimmed.isEmpty) {
        settings.remove('announcement');
      } else {
        settings['announcement'] = trimmed;
      }
    }
    if (showAnnouncement != null) {
      settings['show_announcement'] = showAnnouncement;
    }
    next['settings'] = settings;
  }
  return next;
}

class StorefrontCatalogTheme {
  const StorefrontCatalogTheme({
    required this.id,
    required this.handle,
    required this.name,
    required this.pricingModel,
    this.description,
    this.authorLabel,
    this.isPlatformDefault = false,
  });

  final int id;
  final String handle;
  final String name;
  final String pricingModel;
  final String? description;
  final String? authorLabel;
  final bool isPlatformDefault;

  bool get canInstallFree => pricingModel == 'free';

  factory StorefrontCatalogTheme.fromJson(Map<String, dynamic> json) {
    return StorefrontCatalogTheme(
      id: asInt(json['id']) ?? 0,
      handle: (json['handle'] ?? '').toString(),
      name: (json['name'] ?? 'ثيم').toString(),
      pricingModel: (json['pricing_model'] ?? '').toString(),
      description: _text(json['description']),
      authorLabel: _text(json['author_label']),
      isPlatformDefault: asBool(json['is_platform_default']),
    );
  }
}

class StorefrontThemeInstance {
  const StorefrontThemeInstance({
    required this.id,
    required this.name,
    required this.isActive,
    required this.packageVersionId,
    required this.entitlementId,
    this.draftOverrides = const {},
    this.publishedOverrides = const {},
    this.packageVersion,
  });

  final int id;
  final String name;
  final bool isActive;
  final int packageVersionId;
  final int entitlementId;
  final Map<String, dynamic> draftOverrides;
  final Map<String, dynamic> publishedOverrides;
  final String? packageVersion;

  factory StorefrontThemeInstance.fromJson(Map<String, dynamic> json) {
    final package = json['package_version'] ?? json['packageVersion'];
    return StorefrontThemeInstance(
      id: asInt(json['id']) ?? 0,
      name: (json['name'] ?? 'ثيم مثبت').toString(),
      isActive: asBool(json['is_active']),
      packageVersionId: asInt(json['package_version_id']) ?? 0,
      entitlementId: asInt(json['entitlement_id']) ?? 0,
      draftOverrides: _jsonMap(json['draft_overrides']),
      publishedOverrides: _jsonMap(json['published_overrides']),
      packageVersion: package is Map ? _text(package['version']) : null,
    );
  }
}

class ThemePreviewToken {
  const ThemePreviewToken({
    required this.token,
    required this.expiresIn,
    this.instanceId,
  });

  final String token;
  final int expiresIn;
  final int? instanceId;

  factory ThemePreviewToken.fromJson(Map<String, dynamic> json) {
    return ThemePreviewToken(
      token: (json['token'] ?? '').toString(),
      expiresIn: asInt(json['expires_in']) ?? 0,
      instanceId: asInt(json['instance_id']),
    );
  }
}

class StorefrontThemeEntitlement {
  const StorefrontThemeEntitlement({
    required this.id,
    required this.source,
    required this.pricingModel,
    required this.status,
    this.catalogName,
  });

  final int id;
  final String source;
  final String pricingModel;
  final String status;
  final String? catalogName;

  factory StorefrontThemeEntitlement.fromJson(Map<String, dynamic> json) {
    final catalog = json['catalog_theme'] ?? json['catalogTheme'];
    return StorefrontThemeEntitlement(
      id: asInt(json['id']) ?? 0,
      source: (json['source'] ?? '').toString(),
      pricingModel: (json['pricing_model'] ?? '').toString(),
      status: (json['status'] ?? '').toString(),
      catalogName: catalog is Map ? _text(catalog['name']) : null,
    );
  }
}

abstract class StorefrontThemesApi {
  Future<List<StorefrontCatalogTheme>> catalog();
  Future<List<StorefrontThemeInstance>> instances();
  Future<List<StorefrontThemeEntitlement>> entitlements();
  Future<StorefrontThemeInstance> installFree(int catalogThemeId);
  Future<StorefrontThemeInstance> activate(int instanceId);
  Future<StorefrontThemeInstance> updateDraft(
    int instanceId,
    Map<String, dynamic> draftOverrides,
  );
  Future<StorefrontThemeInstance> publish(int instanceId);
  Future<ThemePreviewToken> previewToken(int instanceId);
  Future<StorefrontThemeInstance> customUpload({
    required List<int> bytes,
    required String filename,
    String? name,
  });
}

class StorefrontThemesClient implements StorefrontThemesApi {
  StorefrontThemesClient({required this.http});

  StorefrontThemesClient.fromSession({
    required String baseUrl,
    required String token,
    required int tenantId,
    Duration timeout = const Duration(seconds: 20),
  }) : http = MuqtarenHttpClient(
         baseUrl: baseUrl,
         token: token,
         tenantId: tenantId,
         timeout: timeout,
       );

  final MuqtarenHttpClient http;

  static const maxPackageBytes = 25 * 1024 * 1024;

  @override
  Future<List<StorefrontCatalogTheme>> catalog() async {
    final decoded = await http.getJson('/storefront-themes/catalog');
    return unwrapObjectList(decoded)
        .map(StorefrontCatalogTheme.fromJson)
        .toList();
  }

  @override
  Future<List<StorefrontThemeInstance>> instances() async {
    final decoded = await http.getJson('/storefront-themes/instances');
    return unwrapObjectList(decoded)
        .map(StorefrontThemeInstance.fromJson)
        .toList();
  }

  @override
  Future<List<StorefrontThemeEntitlement>> entitlements() async {
    final decoded = await http.getJson('/storefront-themes/entitlements');
    return unwrapObjectList(decoded)
        .map(StorefrontThemeEntitlement.fromJson)
        .toList();
  }

  @override
  Future<StorefrontThemeInstance> installFree(int catalogThemeId) async {
    final decoded = await http.sendJson(
      'POST',
      '/storefront-themes/catalog/$catalogThemeId/install-free',
    );
    return StorefrontThemeInstance.fromJson(
      _requireMap(decoded, 'Malformed theme instance'),
    );
  }

  @override
  Future<StorefrontThemeInstance> activate(int instanceId) async {
    final decoded = await http.sendJson(
      'POST',
      '/storefront-themes/instances/$instanceId/activate',
    );
    return StorefrontThemeInstance.fromJson(
      _requireMap(decoded, 'Malformed theme instance'),
    );
  }

  @override
  Future<StorefrontThemeInstance> updateDraft(
    int instanceId,
    Map<String, dynamic> draftOverrides,
  ) async {
    final decoded = await http.sendJson(
      'PUT',
      '/storefront-themes/instances/$instanceId/draft',
      jsonBody: {'draft_overrides': draftOverrides},
    );
    return StorefrontThemeInstance.fromJson(
      _requireMap(decoded, 'Malformed theme instance'),
    );
  }

  @override
  Future<StorefrontThemeInstance> publish(int instanceId) async {
    final decoded = await http.sendJson(
      'POST',
      '/storefront-themes/instances/$instanceId/publish',
    );
    return StorefrontThemeInstance.fromJson(
      _requireMap(decoded, 'Malformed theme instance'),
    );
  }

  @override
  Future<ThemePreviewToken> previewToken(int instanceId) async {
    final decoded = await http.sendJson(
      'POST',
      '/storefront-themes/instances/$instanceId/preview-token',
    );
    final data = _top(decoded)['data'];
    final map = data is Map
        ? Map<String, dynamic>.from(data)
        : _requireMap(decoded, 'Malformed preview token');
    final token = ThemePreviewToken.fromJson(map);
    if (token.token.isEmpty) {
      throw MuqtarenApiException(statusCode: 500, message: 'رمز المعاينة غير متاح');
    }
    return token;
  }

  @override
  Future<StorefrontThemeInstance> customUpload({
    required List<int> bytes,
    required String filename,
    String? name,
  }) async {
    final safeName = themePackageFilename(filename);
    if (bytes.isEmpty) {
      throw MuqtarenApiException(statusCode: 422, message: 'ملف الحزمة فارغ');
    }
    if (bytes.length > maxPackageBytes) {
      throw MuqtarenApiException(
        statusCode: 422,
        message: 'الحزمة أكبر من 25 ميغابايت',
      );
    }
    final fields = <String, String>{};
    final label = name?.trim();
    if (label != null && label.isNotEmpty) fields['name'] = label;
    final decoded = await http.postMultipart(
      '/storefront-themes/custom-upload',
      fields: fields,
      fileField: 'package',
      filename: safeName,
      bytes: bytes,
      contentType: net.MediaType('application', 'zip'),
    );
    return StorefrontThemeInstance.fromJson(
      _requireMap(decoded, 'Malformed theme instance'),
    );
  }
}
