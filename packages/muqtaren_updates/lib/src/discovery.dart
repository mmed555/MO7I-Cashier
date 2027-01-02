import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:package_info_plus/package_info_plus.dart';

import 'channel.dart';
import 'crypto_verify.dart';
import 'manifest.dart';
import 'store.dart';
import 'version.dart';

/// Thrown when a downloaded update artifact fails URL allowlist or SHA-256
/// integrity verification before installer launch (MO7I-SEC-029).
class UpdateIntegrityException implements Exception {
  const UpdateIntegrityException(this.message);

  final String message;

  @override
  String toString() => 'UpdateIntegrityException: $message';
}

class LocalBuild {
  const LocalBuild({required this.version, this.installerStore});

  final AppVersion version;
  final String? installerStore;
}

class UpdateOffer {
  const UpdateOffer({required this.channel, required this.manifest});

  final UpdateChannel channel;
  final UpdateManifest manifest;

  AppVersion get version => manifest.version;
  Uri get downloadUrl => manifest.downloadUrl;
  String get sha256 => manifest.sha256;
  String? get notes => manifest.notes;
}

class UpdateDiscovery {
  const UpdateDiscovery({
    this.client,
    this.clock,
    this.readLocal,
    this.manifestUri,
    this.publicKeyHex,
    this.timeout = const Duration(seconds: 8),
    this.minInterval = const Duration(hours: 12),
  });

  final http.Client? client;
  final DateTime Function()? clock;
  final Future<LocalBuild?> Function()? readLocal;
  final Uri? Function(UpdateChannel channel)? manifestUri;
  final String? publicKeyHex;
  final Duration timeout;
  final Duration minInterval;

  Future<UpdateOffer?> discover({
    required UpdateChannel channel,
    required UpdateCheckStore store,
  }) async {
    final local = await _readLocal();
    if (local == null) return null;
    if (channel == UpdateChannel.android &&
        local.installerStore == playStoreInstaller) {
      return null;
    }

    final now = (clock ?? DateTime.now)().toUtc();
    final last = await store.lastAttemptAt(channel);
    if (_stillCoolingDown(last, now)) return null;

    await store.markAttempt(channel, now);

    final uri = (manifestUri ?? manifestUriFor)(channel);
    if (uri == null) return null;
    final manifest = await fetchUpdateManifest(
      url: uri,
      channel: channel,
      client: client,
      publicKeyHex: publicKeyHex,
      timeout: timeout,
    );
    if (manifest == null) return null;
    if (!manifest.version.isNewerThan(local.version)) return null;

    final dismissed = await store.dismissed(channel);
    if (dismissed != null && !manifest.version.isNewerThan(dismissed)) {
      return null;
    }
    return UpdateOffer(channel: channel, manifest: manifest);
  }

  Future<LocalBuild?> _readLocal() async {
    final reader = readLocal ?? readPackageLocalBuild;
    try {
      return await reader();
    } on Object {
      return null;
    }
  }

  bool _stillCoolingDown(DateTime? last, DateTime now) {
    if (last == null) return false;
    if (!last.isBefore(now)) return true;
    return now.difference(last) < minInterval;
  }
}

Future<LocalBuild?> readPackageLocalBuild() async {
  try {
    final info = await PackageInfo.fromPlatform();
    final version = parseLocalVersion(info.version, info.buildNumber);
    if (version == null) return null;
    return LocalBuild(version: version, installerStore: info.installerStore);
  } on Object {
    return null;
  }
}

Future<UpdateManifest?> fetchUpdateManifest({
  required Uri url,
  required UpdateChannel channel,
  http.Client? client,
  String? publicKeyHex,
  Duration timeout = const Duration(seconds: 8),
}) async {
  final owned = client == null;
  final http.Client httpClient = client ?? http.Client();
  try {
    final response = await httpClient
        .get(
          url,
          headers: const {
            'User-Agent': 'muqtaren-cashier',
            'Accept': 'application/json',
          },
        )
        .timeout(timeout);
    if (response.statusCode != 200) return null;
    if (response.bodyBytes.length > 65536) return null;
    return tryParseUpdateManifest(
      utf8.decode(response.bodyBytes),
      expectedChannel: channel,
      publicKeyHex: publicKeyHex,
    );
  } on Object {
    return null;
  } finally {
    if (owned) httpClient.close();
  }
}

/// Downloads the artifact referenced by [manifest], verifies its SHA-256
/// digest before persisting to [destination], and rejects any mismatch
/// (MO7I-SEC-029 / CWE-494).
Future<File> downloadAndVerifyUpdate({
  required UpdateManifest manifest,
  required File destination,
  http.Client? client,
  Duration timeout = const Duration(minutes: 2),
  int maxBytes = 256 * 1024 * 1024,
}) async {
  if (!isAllowedDownloadUrl(
    manifest.downloadUrl,
    assetName: manifest.assetName,
  )) {
    throw const UpdateIntegrityException('Disallowed update download URL');
  }
  if (!isValidSha256Hex(manifest.sha256)) {
    throw const UpdateIntegrityException('Missing or invalid manifest SHA-256');
  }

  final owned = client == null;
  final http.Client httpClient = client ?? http.Client();
  final tempFile = File('${destination.path}.part');
  try {
    final response = await httpClient
        .get(
          manifest.downloadUrl,
          headers: const {'User-Agent': 'muqtaren-cashier'},
        )
        .timeout(timeout);
    if (response.statusCode != 200) {
      throw UpdateIntegrityException(
        'Update download failed with HTTP ${response.statusCode}',
      );
    }
    final bytes = response.bodyBytes;
    if (bytes.length > maxBytes) {
      throw const UpdateIntegrityException('Update artifact exceeds size limit');
    }
    if (!verifyBytesSha256(bytes, manifest.sha256)) {
      throw const UpdateIntegrityException(
        'Downloaded update SHA-256 mismatch',
      );
    }

    if (!destination.parent.existsSync()) {
      destination.parent.createSync(recursive: true);
    }
    await tempFile.writeAsBytes(bytes, flush: true);
    return await tempFile.rename(destination.path);
  } on Object {
    if (tempFile.existsSync()) {
      await tempFile.delete();
    }
    rethrow;
  } finally {
    if (owned) httpClient.close();
  }
}
