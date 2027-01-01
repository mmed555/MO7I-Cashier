import 'dart:convert';

import 'channel.dart';
import 'crypto_verify.dart';
import 'version.dart';

class UpdateManifest {
  const UpdateManifest({
    required this.version,
    required this.downloadUrl,
    this.sha256 = '',
    this.signature = '',
    this.notes,
    this.channel,
    this.assetName,
  });

  final AppVersion version;
  final Uri downloadUrl;
  final String sha256;
  final String signature;
  final String? notes;
  final UpdateChannel? channel;
  final String? assetName;
}

/// Deterministic UTF-8 signing payload shared by `muqtaren_updates` and
/// `scripts/windows/build-and-publish.ps1` (MO7I-SEC-029).
String canonicalUpdateManifestPayload({
  required UpdateChannel channel,
  required String version,
  required int build,
  required String assetName,
  required String downloadUrl,
  required String sha256,
}) {
  return [
    'muqtaren-update-v1',
    'channel=${channel.wire}',
    'version=$version',
    'build=$build',
    'asset_name=$assetName',
    'download_url=$downloadUrl',
    'sha256=${sha256.toLowerCase()}',
  ].join('\n');
}

/// Parses schema 1 (or a body that omits `schema`) and enforces Ed25519
/// manifest signature + valid SHA-256 integrity hash (MO7I-SEC-029).
///
/// Fails closed (returns null) when [publicKeyHex] (defaults to
/// [updateManifestPublicKeyHex]) is missing/invalid, when `sha256` or
/// `signature` is missing/malformed, or when signature verification fails.
UpdateManifest? tryParseUpdateManifest(
  String body, {
  UpdateChannel? expectedChannel,
  String? publicKeyHex,
}) {
  try {
    final effectiveKey = (publicKeyHex ?? updateManifestPublicKeyHex).trim();
    if (!isValidEd25519PublicKeyHex(effectiveKey)) return null;

    final decoded = jsonDecode(body);
    if (decoded is! Map) return null;
    final map = Map<Object?, Object?>.from(decoded);
    if (map.containsKey('schema') && map['schema'] != 1) return null;

    final versionRaw = map['version'];
    final buildRaw = map['build'];
    final urlRaw = map['download_url'];
    final channelRaw = map['channel'];
    final assetNameRaw = map['asset_name'];
    final sha256Raw = map['sha256'];
    final signatureRaw = map['signature'];

    if (versionRaw is! String || urlRaw is! String) return null;
    if (channelRaw is! String) return null;
    if (assetNameRaw is! String || assetNameRaw.trim().isEmpty) return null;
    if (sha256Raw is! String || !isValidSha256Hex(sha256Raw.trim())) {
      return null;
    }
    if (signatureRaw is! String ||
        !isValidEd25519SignatureHex(signatureRaw.trim())) {
      return null;
    }

    if (map.containsKey('signature_alg') && map['signature_alg'] != null) {
      final alg = map['signature_alg'];
      if (alg is! String || alg.trim().toLowerCase() != 'ed25519') {
        return null;
      }
    }

    final build = _wholeInt(buildRaw);
    if (build == null) return null;
    final versionText = versionRaw.trim();
    final version = parseReleaseVersion(versionText, build);
    if (version == null) return null;

    final normalizedUrlRaw = urlRaw.trim();
    final downloadUrl = Uri.tryParse(normalizedUrlRaw);
    if (downloadUrl == null) return null;

    final assetName = assetNameRaw.trim();
    if (!isAllowedDownloadUrl(downloadUrl, assetName: assetName)) return null;

    final channel = switch (channelRaw.trim()) {
      'android' => UpdateChannel.android,
      'windows' => UpdateChannel.windows,
      _ => null,
    };
    if (channel == null) return null;
    if (expectedChannel != null && channel != expectedChannel) return null;

    if (!_optionalString(map, 'tag')) return null;
    if (!_optionalString(map, 'published_at')) return null;

    final sha256 = sha256Raw.trim().toLowerCase();
    final signature = signatureRaw.trim().toLowerCase();
    final canonical = canonicalUpdateManifestPayload(
      channel: channel,
      version: versionText,
      build: build,
      assetName: assetName,
      downloadUrl: normalizedUrlRaw,
      sha256: sha256,
    );
    if (!verifyEd25519Signature(
      message: utf8.encode(canonical),
      signatureHex: signature,
      publicKeyHex: effectiveKey,
    )) {
      return null;
    }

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
      sha256: sha256,
      signature: signature,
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

/// HTTPS asset on [updateAssetsHost] only: `/android/*.apk` or `/windows/*.exe`.
bool isAllowedDownloadUrl(Uri url, {String? assetName}) {
  if (url.scheme != 'https' || url.userInfo.isNotEmpty) return false;
  if (url.host != updateAssetsHost) return false;
  if (url.hasQuery || url.fragment.isNotEmpty) return false;
  if (url.path.contains('..') || url.path.contains('\\')) return false;

  final segments = url.pathSegments;
  if (segments.length != 2 || segments.any((part) => part.isEmpty)) {
    return false;
  }
  final dir = segments[0];
  final file = Uri.decodeComponent(segments[1]);
  if (file.contains('/') || file.contains('\\') || file.contains('..')) {
    return false;
  }
  final lower = file.toLowerCase();
  final okExt = switch (dir) {
    'android' => lower.endsWith('.apk'),
    'windows' => lower.endsWith('.exe'),
    _ => false,
  };
  if (!okExt) return false;
  if (assetName != null && assetName != file) return false;
  return true;
}
