import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:muqtaren_updates/src/channel.dart';
import 'package:muqtaren_updates/src/manifest.dart';

const _apk = 'https://releases.muqtaren.com/android/app-release.apk';

void main() {
  test('parses the minimal contract and ignores unknown fields', () {
    final manifest = tryParseUpdateManifest(
      jsonEncode({
        'version': '0.2.0',
        'build': 3,
        'download_url': _apk,
        'notes': '  إصلاح الطباعة  ',
        'min_build': 99,
        'extra': true,
      }),
      expectedChannel: UpdateChannel.android,
    );
    expect(manifest, isNotNull);
    expect(manifest!.version.label, '0.2.0+3');
    expect(manifest.notes, 'إصلاح الطباعة');
    expect(manifest.downloadUrl.toString(), _apk);
  });

  test('accepts schema 1 and the publisher fields', () {
    final manifest = tryParseUpdateManifest(
      jsonEncode({
        'schema': 1,
        'channel': 'windows',
        'version': '0.1.0',
        'build': 1,
        'tag': 'desktop-v0.1.0',
        'asset_name': 'muqtaren-cashier-0.1.0-windows-x64-setup.exe',
        'download_url':
            'https://releases.muqtaren.com/windows/muqtaren-cashier-0.1.0-windows-x64-setup.exe',
        'sha256': 'abc',
        'published_at': '2026-12-18T00:00:00Z',
      }),
      expectedChannel: UpdateChannel.windows,
    );
    expect(manifest?.version.build, 1);
    expect(manifest?.channel, UpdateChannel.windows);
  });

  test('rejects bad json, schema, channel, host, scheme, and asset name', () {
    expect(tryParseUpdateManifest('nope'), isNull);
    expect(tryParseUpdateManifest('[]'), isNull);
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'schema': 2,
          'version': '1.0.0',
          'build': 1,
          'download_url': _apk,
        }),
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'channel': 'ios',
          'version': '1.0.0',
          'build': 1,
          'download_url': _apk,
        }),
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'channel': 'windows',
          'version': '1.0.0',
          'build': 1,
          'download_url': _apk,
        }),
        expectedChannel: UpdateChannel.android,
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'version': '1.0.0',
          'build': 1,
          'download_url':
              'http://releases.muqtaren.com/android/app-release.apk',
        }),
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'version': '1.0.0',
          'build': 1,
          'download_url':
              'https://github.com/mmed555/MO7I-Cashier/releases/download/mobile-v1.0.0/app-release.apk',
        }),
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({'version': '1.0.0', 'build': '2', 'download_url': _apk}),
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'version': '1.0.0',
          'build': 1,
          'download_url': _apk,
          'asset_name': 'other.apk',
        }),
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'version': '1.0.0',
          'build': 1,
          'download_url': '$_apk?token=secret',
        }),
      ),
      isNull,
    );
  });

  test('manifest override allows https and loopback http only', () {
    expect(
      parseManifestOverride('https://example.test/update.json')?.host,
      'example.test',
    );
    expect(
      parseManifestOverride('http://127.0.0.1:8765/update.json')?.host,
      '127.0.0.1',
    );
    expect(parseManifestOverride('http://example.test/update.json'), isNull);
    expect(parseManifestOverride('file:///tmp/update.json'), isNull);
  });

  test('default channel urls match the MUQTAREN CDN host', () {
    expect(
      manifestUriFor(UpdateChannel.android).toString(),
      androidUpdateManifestUrl,
    );
    expect(
      manifestUriFor(UpdateChannel.windows).toString(),
      windowsUpdateManifestUrl,
    );
    expect(androidUpdateManifestUrl, contains(updateAssetsHost));
    expect(windowsUpdateManifestUrl, contains(updateAssetsHost));
  });
}
