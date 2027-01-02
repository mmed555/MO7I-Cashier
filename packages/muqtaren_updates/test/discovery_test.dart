import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:muqtaren_updates/src/channel.dart';
import 'package:muqtaren_updates/src/discovery.dart';
import 'package:muqtaren_updates/src/manifest.dart';
import 'package:muqtaren_updates/src/store.dart';
import 'package:muqtaren_updates/src/version.dart';

const _apk =
    'https://releases.muqtaren.com/android/app-release.apk';
const _shaApk =
    '359dcfd67f147e5bd5dac6a7260380828cf572a8ad8e4244f0d078f41d9caec7';
// RFC 8032 section 7.1 test public key (test fixture only; never used in production).
const _testPubKey =
    'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a';
const _sigsByBuild = <int, String>{
  2: '945d72a363e4bc7aa695fc21d22292f55e611599cffc1bea7d5306baf5893f9a'
      '38deac19d10ff43e60b71893cc55b6c945c3c6ae8d4fc03f3a66152def7d3c0f',
  3: '03c838a5941572bc43a6cffec490d536aeb44cc10e441070a5f7f6fdd47bd7e7'
      '584af59b5790be319d2ab20e7fa6096358566fa0b3993e6cb6e7cac5775fc00e',
  4: '14540fa3269d481d004e6600078276ecb28997b444dd488370b96b7c8db5ae7e'
      '7a1567c487fb3823e0b9e98066a81c53b328598b81bd26a980f76dc1ca939b0d',
};

void main() {
  final now = DateTime.utc(2026, 12, 18, 12);

  UpdateDiscovery discovery({
    required http.Client client,
    LocalBuild? local,
    DateTime Function()? clock,
    String? publicKeyHex = _testPubKey,
  }) {
    return UpdateDiscovery(
      client: client,
      clock: clock ?? () => now,
      readLocal: () async =>
          local ?? LocalBuild(version: parseReleaseVersion('0.1.1', 2)!),
      manifestUri: (_) => Uri.parse('https://example.test/update.json'),
      publicKeyHex: publicKeyHex,
    );
  }

  Map<String, Object?> manifestBody({int build = 3, String version = '0.1.1'}) {
    return {
      'schema': 1,
      'channel': 'android',
      'version': version,
      'build': build,
      'asset_name': 'app-release.apk',
      'download_url': _apk,
      'sha256': _shaApk,
      'signature_alg': 'ed25519',
      'signature': _sigsByBuild[build],
      'notes': 'ملاحظات',
    };
  }

  test('downloadAndVerifyUpdate accepts matching sha256 and rejects tampered bytes', () async {
    final tempDir = await Directory.systemTemp.createTemp('muqtaren-upd-');
    addTearDown(() async {
      if (tempDir.existsSync()) await tempDir.delete(recursive: true);
    });
    final manifest = UpdateManifest(
      version: parseReleaseVersion('0.1.1', 3)!,
      downloadUrl: Uri.parse(_apk),
      assetName: 'app-release.apk',
      sha256: _shaApk,
      signature: _sigsByBuild[3]!,
      channel: UpdateChannel.android,
    );

    final okFile = File('${tempDir.path}/ok.apk');
    final okClient = MockClient(
      (_) async => http.Response.bytes(utf8.encode('synthetic-apk-bytes'), 200),
    );
    final saved = await downloadAndVerifyUpdate(
      manifest: manifest,
      destination: okFile,
      client: okClient,
    );
    expect(saved.existsSync(), isTrue);
    expect(await saved.readAsString(), 'synthetic-apk-bytes');

    final badFile = File('${tempDir.path}/bad.apk');
    final badClient = MockClient(
      (_) async => http.Response.bytes(utf8.encode('tampered-apk-bytes'), 200),
    );
    await expectLater(
      downloadAndVerifyUpdate(
        manifest: manifest,
        destination: badFile,
        client: badClient,
      ),
      throwsA(isA<UpdateIntegrityException>()),
    );
    expect(badFile.existsSync(), isFalse);
    expect(File('${badFile.path}.part').existsSync(), isFalse);
  });

  test('prompts when remote build is greater and sends no token', () async {
    late http.Request seen;
    final client = MockClient((request) async {
      seen = request;
      return _jsonResponse(manifestBody());
    });
    final store = MemoryUpdateCheckStore();
    final offer = await discovery(client: client)
        .discover(channel: UpdateChannel.android, store: store);
    expect(offer?.version.label, '0.1.1+3');
    expect(offer?.notes, 'ملاحظات');
    expect(seen.headers['User-Agent'], 'muqtaren-cashier');
    expect(
      seen.headers.keys.map((key) => key.toLowerCase()),
      isNot(contains('authorization')),
    );
    expect(store.attempts[UpdateChannel.android], now);
  });

  test('stays quiet when remote is not newer', () async {
    final client = MockClient(
      (_) async => _jsonResponse(manifestBody(build: 2)),
    );
    final offer = await discovery(
      client: client,
    ).discover(channel: UpdateChannel.android, store: MemoryUpdateCheckStore());
    expect(offer, isNull);
  });

  test('404, bad json, and timeout stay silent', () async {
    final missing = MockClient((_) async => http.Response('missing', 404));
    expect(
      await discovery(client: missing).discover(
        channel: UpdateChannel.android,
        store: MemoryUpdateCheckStore(),
      ),
      isNull,
    );

    final garbage = MockClient((_) async => http.Response('{', 200));
    expect(
      await discovery(client: garbage).discover(
        channel: UpdateChannel.android,
        store: MemoryUpdateCheckStore(),
      ),
      isNull,
    );

    final slow = _DelayedClient(const Duration(milliseconds: 80));
    final quiet = await UpdateDiscovery(
      client: slow,
      clock: () => now,
      timeout: const Duration(milliseconds: 20),
      readLocal: () async =>
          LocalBuild(version: parseReleaseVersion('0.1.0', 1)!),
      manifestUri: (_) => Uri.parse('https://example.test/update.json'),
    ).discover(channel: UpdateChannel.android, store: MemoryUpdateCheckStore());
    expect(quiet, isNull);
    await Future<void>.delayed(const Duration(milliseconds: 100));
  });

  test('one attempt per 12 hours', () async {
    var hits = 0;
    final client = MockClient((_) async {
      hits++;
      return _jsonResponse(manifestBody());
    });
    final store = MemoryUpdateCheckStore();
    final first = discovery(client: client);
    expect(
      (await first.discover(
        channel: UpdateChannel.android,
        store: store,
      ))?.version.build,
      3,
    );
    final second = discovery(
      client: client,
      clock: () => now.add(const Duration(hours: 11)),
    );
    expect(
      await second.discover(channel: UpdateChannel.android, store: store),
      isNull,
    );
    expect(hits, 1);

    final later = discovery(
      client: client,
      clock: () => now.add(const Duration(hours: 12)),
    );
    expect(
      await later.discover(channel: UpdateChannel.android, store: store),
      isNotNull,
    );
    expect(hits, 2);
  });

  test('dismissed pair stays quiet until a greater pair exists', () async {
    final store = MemoryUpdateCheckStore();
    await store.rememberDismissal(
      UpdateChannel.android,
      parseReleaseVersion('0.1.1', 3)!,
    );
    final same = MockClient((_) async => _jsonResponse(manifestBody(build: 3)));
    expect(
      await discovery(client: same)
          .discover(channel: UpdateChannel.android, store: store),
      isNull,
    );

    final greater = MockClient(
      (_) async => _jsonResponse(manifestBody(build: 4)),
    );
    expect(
      (await discovery(
        client: greater,
        clock: () => now.add(const Duration(hours: 12)),
      ).discover(channel: UpdateChannel.android, store: store))?.version.build,
      4,
    );
  });

  test('play-installed android skips the network', () async {
    var hits = 0;
    final client = MockClient((_) async {
      hits++;
      return _jsonResponse(manifestBody());
    });
    final offer = await discovery(
      client: client,
      local: LocalBuild(
        version: parseReleaseVersion('0.1.0', 1)!,
        installerStore: playStoreInstaller,
      ),
    ).discover(channel: UpdateChannel.android, store: MemoryUpdateCheckStore());
    expect(offer, isNull);
    expect(hits, 0);
  });
}

http.Response _jsonResponse(Map<String, Object?> body) {
  return http.Response.bytes(
    utf8.encode(jsonEncode(body)),
    200,
    headers: const {'content-type': 'application/json; charset=utf-8'},
  );
}

class _DelayedClient extends http.BaseClient {
  _DelayedClient(this.delay);

  final Duration delay;

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) {
    return Future<http.StreamedResponse>.delayed(delay, () {
      return http.StreamedResponse(
        Stream<List<int>>.value(utf8.encode('{}')),
        200,
      );
    });
  }
}
