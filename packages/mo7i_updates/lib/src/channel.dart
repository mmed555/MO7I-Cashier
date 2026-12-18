import 'dart:io' show Platform;

import 'package:flutter/foundation.dart';

/// Public release channel. Apps never call private `mmed555/MO7I-Cashier`.
enum UpdateChannel {
  android,
  windows;

  String get wire => name;
}

const updateManifestOverrideKey = 'MO7I_UPDATE_MANIFEST_URL';

const androidUpdateManifestUrl =
    'https://github.com/mmed555/MO7I-Cashier-releases/releases/download/channel-android/update.json';

const windowsUpdateManifestUrl =
    'https://github.com/mmed555/MO7I-Cashier-releases/releases/download/channel-windows/update.json';

const playStoreInstaller = 'com.android.vending';

/// Compile-time override for tests (`--dart-define=MO7I_UPDATE_MANIFEST_URL=`).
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

/// Widget tests must not GET GitHub. An explicit override opts back in.
bool automaticCheckSuppressed() {
  const override = String.fromEnvironment(updateManifestOverrideKey);
  if (override.isNotEmpty) return false;
  if (kIsWeb) return true;
  return Platform.environment['FLUTTER_TEST'] == 'true';
}
