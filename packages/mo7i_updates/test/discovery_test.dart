import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mo7i_updates/src/channel.dart';
import 'package:mo7i_updates/src/discovery.dart';
import 'package:mo7i_updates/src/store.dart';
import 'package:mo7i_updates/src/version.dart';

const _apk =
    'https://github.com/mmed555/MO7I-Cashier-releases/releases/download/mobile-v0.2.0/app-release.apk';

void main() {
  final now = DateTime.utc(2026, 12, 18, 12);

  UpdateDiscovery discovery({
    required http.Client client,
    LocalBuild? local,
    DateTime Function()? clock,
  }) {
    return UpdateDiscovery(
      client: client,
      clock: clock ?? () => now,
      readLocal: () async =>
          local ?? LocalBuild(version: parseReleaseVersion('0.1.1', 2)!),
      manifestUri: (_) => Uri.parse('https://example.test/update.json'),
    );
  }

  Map<String, Object?> manifestBody({int build = 3, String version = '0.1.1'}) {
    return {
      'schema': 1,
      'channel': 'android',
      'version': version,
      'build': build,
      'download_url': _apk,
      'notes': 'ملاحظات',
    };
  }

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
    expect(seen.headers['User-Agent'], 'mo7i-cashier');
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
