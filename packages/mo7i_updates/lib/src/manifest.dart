import 'dart:convert';

import 'channel.dart';
import 'version.dart';

const _downloadPrefix = '/mmed555/MO7I-Cashier-releases/releases/download/';

class UpdateManifest {
  const UpdateManifest({
    required this.version,
    required this.downloadUrl,
    this.notes,
    this.channel,
    this.assetName,
  });

  final AppVersion version;
  final Uri downloadUrl;
  final String? notes;
  final UpdateChannel? channel;
  final String? assetName;
}

/// Parses schema 1 (or a body that omits `schema`). Unknown fields are ignored.
/// `min_version` / `min_build` are not read. Returns null on any contract miss.
UpdateManifest? tryParseUpdateManifest(
  String body, {
  UpdateChannel? expectedChannel,
}) {
  try {
    final decoded = jsonDecode(body);
    if (decoded is! Map) return null;
    final map = Map<Object?, Object?>.from(decoded);
    if (map.containsKey('schema') && map['schema'] != 1) return null;

    final versionRaw = map['version'];
    final buildRaw = map['build'];
    final urlRaw = map['download_url'];
    if (versionRaw is! String || urlRaw is! String) return null;
    final build = _wholeInt(buildRaw);
    if (build == null) return null;
    final version = parseReleaseVersion(versionRaw, build);
    if (version == null) return null;

    final downloadUrl = Uri.tryParse(urlRaw.trim());
    if (downloadUrl == null) return null;

    String? assetName;
    if (map.containsKey('asset_name') && map['asset_name'] != null) {
      final raw = map['asset_name'];
      if (raw is! String || raw.trim().isEmpty) return null;
      assetName = raw.trim();
    }
    if (!isAllowedDownloadUrl(downloadUrl, assetName: assetName)) return null;

    UpdateChannel? channel;
    if (map.containsKey('channel') && map['channel'] != null) {
      final raw = map['channel'];
      if (raw is! String) return null;
      channel = switch (raw) {
        'android' => UpdateChannel.android,
        'windows' => UpdateChannel.windows,
        _ => null,
      };
      if (channel == null) return null;
      if (expectedChannel != null && channel != expectedChannel) return null;
    }

    if (!_optionalString(map, 'tag')) return null;
    if (!_optionalString(map, 'sha256')) return null;
    if (!_optionalString(map, 'published_at')) return null;

    String? notes;
    if (map.containsKey('notes') && map['notes'] != null) {
      final raw = map['notes'];
      if (raw is! String) return null;
      final trimmed = raw.trim();
      if (trimmed.isNotEmpty) notes = trimmed;
    }

    return UpdateManifest(
      version: version,
      downloadUrl: downloadUrl,
      notes: notes,
      channel: channel,
      assetName: assetName,
    );
  } on Object {
    return null;
  }
}

bool _optionalString(Map<Object?, Object?> map, String key) {
  if (!map.containsKey(key) || map[key] == null) return true;
  return map[key] is String;
}

int? _wholeInt(Object? value) {
  if (value is int && value >= 0) return value;
  if (value is num && value >= 0 && value == value.roundToDouble()) {
    return value.toInt();
  }
  return null;
}

/// Public GitHub release asset on the assets repo, `.apk` or `.exe` only.
bool isAllowedDownloadUrl(Uri url, {String? assetName}) {
  if (url.scheme != 'https' || url.userInfo.isNotEmpty) return false;
  if (url.host != 'github.com') return false;
  if (url.hasQuery || url.fragment.isNotEmpty) return false;
  if (url.path.contains('..') || url.path.contains('\\')) return false;
  if (!url.path.startsWith(_downloadPrefix)) return false;

  final rest = url.path.substring(_downloadPrefix.length);
  final segments = rest.split('/');
  if (segments.length != 2 || segments.any((part) => part.isEmpty)) {
    return false;
  }
  final file = Uri.decodeComponent(segments[1]);
  if (file.contains('/') || file.contains('\\') || file.contains('..')) {
    return false;
  }
  final lower = file.toLowerCase();
  if (!lower.endsWith('.apk') && !lower.endsWith('.exe')) return false;
  if (assetName != null && assetName != file) return false;
  return true;
}
