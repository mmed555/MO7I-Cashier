import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:package_info_plus/package_info_plus.dart';

import 'channel.dart';
import 'manifest.dart';
import 'store.dart';
import 'version.dart';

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
  String? get notes => manifest.notes;
}

class UpdateDiscovery {
  const UpdateDiscovery({
    this.client,
    this.clock,
    this.readLocal,
    this.manifestUri,
    this.timeout = const Duration(seconds: 8),
    this.minInterval = const Duration(hours: 12),
  });

  final http.Client? client;
  final DateTime Function()? clock;
  final Future<LocalBuild?> Function()? readLocal;
  final Uri? Function(UpdateChannel channel)? manifestUri;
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
    );
  } on Object {
    return null;
  } finally {
    if (owned) httpClient.close();
  }
}
