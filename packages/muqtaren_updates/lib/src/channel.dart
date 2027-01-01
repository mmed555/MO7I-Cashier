import 'dart:io' show Platform;

import 'package:flutter/foundation.dart';

/// Soft-update channel. Apps never call private `mmed555/MO7I-Cashier`
/// and never embed a GitHub token. Manifests live on the MUQTAREN CDN host.
enum UpdateChannel {
  android,
  windows;

  String get wire => name;
}

const updateManifestOverrideKey = 'MUQTAREN_UPDATE_MANIFEST_URL';

/// Compile-time Ed25519 public key (64 lowercase/uppercase hex chars) embedded
/// via `--dart-define=MUQTAREN_UPDATE_MANIFEST_PUBKEY=<hex>` (MO7I-SEC-029).
///
/// Updates fail closed when this key is empty or invalid so unsigned manifests
/// are never accepted in production builds.
const updateManifestPublicKeyKey = 'MUQTAREN_UPDATE_MANIFEST_PUBKEY';
const updateManifestPublicKeyHex = String.fromEnvironment(
  updateManifestPublicKeyKey,
);

/// Operator-hosted static channel (aaPanel / nginx). Not a public GitHub repo.
const updateAssetsHost = 'releases.muqtaren.com';

const androidUpdateManifestUrl =
    'https://$updateAssetsHost/android/update.json';

const windowsUpdateManifestUrl =
    'https://$updateAssetsHost/windows/update.json';

const playStoreInstaller = 'com.android.vending';

/// Compile-time override for tests (`--dart-define=MUQTAREN_UPDATE_MANIFEST_URL=`).
Uri? manifestUriFor(UpdateChannel channel) {
  const override = String.fromEnvironment(updateManifestOverrideKey);
  if (override.isNotEmpty) return parseManifestOverride(override);
  return Uri.parse(switch (channel) {
    UpdateChannel.android => androidUpdateManifestUrl,
    UpdateChannel.windows => windowsUpdateManifestUrl,
  });
}

/// HTTPS, or HTTP only on loopback so a local fixture server can stand in.
Uri? parseManifestOverride(String raw) {
  final uri = Uri.tryParse(raw.trim());
  if (uri == null || !uri.hasScheme || uri.host.isEmpty) return null;
  if (uri.userInfo.isNotEmpty) return null;
  if (uri.scheme == 'https') return uri;
  final loopback =
      uri.host == 'localhost' || uri.host == '127.0.0.1' || uri.host == '::1';
  if (uri.scheme == 'http' && loopback) return uri;
  return null;
}

/// Android app → android channel. Windows desktop → windows channel.
/// A manifest override selects the only allowed channel so Linux test runs
/// can point at a fixture without shipping that channel in production.
UpdateChannel? selectUpdateChannel(Set<UpdateChannel> allowed) {
  if (allowed.isEmpty || kIsWeb) return null;
  if (Platform.isAndroid && allowed.contains(UpdateChannel.android)) {
    return UpdateChannel.android;
  }
  if (Platform.isWindows && allowed.contains(UpdateChannel.windows)) {
    return UpdateChannel.windows;
  }
  const override = String.fromEnvironment(updateManifestOverrideKey);
  if (override.isNotEmpty && allowed.length == 1) return allowed.single;
  return null;
}

/// Widget tests must not GET the live channel. An explicit override opts back in.
bool automaticCheckSuppressed() {
  const override = String.fromEnvironment(updateManifestOverrideKey);
  if (override.isNotEmpty) return false;
  if (kIsWeb) return true;
  return Platform.environment['FLUTTER_TEST'] == 'true';
}
