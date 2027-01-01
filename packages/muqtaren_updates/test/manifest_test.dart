import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:muqtaren_updates/src/channel.dart';
import 'package:muqtaren_updates/src/manifest.dart';

const _apk = 'https://releases.muqtaren.com/android/app-release.apk';
const _shaAbc =
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
// RFC 8032 section 7.1 test public key (test fixture only; never used in production).
const _testPubKey =
    'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a';
const _sigAndroid0203 =
    'edd87e8a8b98d8ef911eef51e04aea4a5e4e75f900c86415a1c68182381a7c9f'
    'c2f23cfa2a179ca5c26d8a3b544f25e606a58b02e04c4057b7dfe5dd81ff7108';
const _sigWindows0101 =
    '387688e179c57804ee2048bd1b27d308235057b28f2a01bd9f8cd33209aca4c5'
    '9a7b6888a2092756ca6712717339e3f052d57bc291eabb689266fb9ff2c6a405';

void main() {
  test('parses a validly signed manifest and ignores unknown fields', () {
    final manifest = tryParseUpdateManifest(
      jsonEncode({
        'channel': 'android',
        'version': '0.2.0',
        'build': 3,
        'asset_name': 'app-release.apk',
        'download_url': _apk,
        'sha256': _shaAbc,
        'signature_alg': 'ed25519',
        'signature': _sigAndroid0203,
        'notes': '  إصلاح الطباعة  ',
        'min_build': 99,
        'extra': true,
      }),
      expectedChannel: UpdateChannel.android,
      publicKeyHex: _testPubKey,
    );
    expect(manifest, isNotNull);
    expect(manifest!.version.label, '0.2.0+3');
    expect(manifest.notes, 'إصلاح الطباعة');
    expect(manifest.downloadUrl.toString(), _apk);
    expect(manifest.sha256, _shaAbc);
  });

  test('accepts schema 1 and the signed publisher fields', () {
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
        'sha256': _shaAbc,
        'signature_alg': 'ed25519',
        'signature': _sigWindows0101,
        'published_at': '2026-12-18T00:00:00Z',
      }),
      expectedChannel: UpdateChannel.windows,
      publicKeyHex: _testPubKey,
    );
    expect(manifest?.version.build, 1);
    expect(manifest?.channel, UpdateChannel.windows);
  });

  test('fails closed on missing key, bad signature, missing sha256, or tampered field', () {
    final validBody = jsonEncode({
      'schema': 1,
      'channel': 'android',
      'version': '0.2.0',
      'build': 3,
      'asset_name': 'app-release.apk',
      'download_url': _apk,
      'sha256': _shaAbc,
      'signature_alg': 'ed25519',
      'signature': _sigAndroid0203,
    });

    // Missing embedded public key.
    expect(
      tryParseUpdateManifest(
        validBody,
        expectedChannel: UpdateChannel.android,
        publicKeyHex: '',
      ),
      isNull,
    );
    // Tampered sha256 invalidates signature.
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'schema': 1,
          'channel': 'android',
          'version': '0.2.0',
          'build': 3,
          'asset_name': 'app-release.apk',
          'download_url': _apk,
          'sha256': '0' * 64,
          'signature_alg': 'ed25519',
          'signature': _sigAndroid0203,
        }),
        expectedChannel: UpdateChannel.android,
        publicKeyHex: _testPubKey,
      ),
      isNull,
    );
    // Missing signature.
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'schema': 1,
          'channel': 'android',
          'version': '0.2.0',
          'build': 3,
          'asset_name': 'app-release.apk',
          'download_url': _apk,
          'sha256': _shaAbc,
        }),
        expectedChannel: UpdateChannel.android,
        publicKeyHex: _testPubKey,
      ),
      isNull,
    );
    // Wrong algorithm label.
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'schema': 1,
          'channel': 'android',
          'version': '0.2.0',
          'build': 3,
          'asset_name': 'app-release.apk',
          'download_url': _apk,
          'sha256': _shaAbc,
          'signature_alg': 'none',
          'signature': _sigAndroid0203,
        }),
        expectedChannel: UpdateChannel.android,
        publicKeyHex: _testPubKey,
      ),
      isNull,
    );
    // Non-hex / short sha256.
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'schema': 1,
          'channel': 'android',
          'version': '0.2.0',
          'build': 3,
          'asset_name': 'app-release.apk',
          'download_url': _apk,
          'sha256': 'abc',
          'signature': _sigAndroid0203,
        }),
        expectedChannel: UpdateChannel.android,
        publicKeyHex: _testPubKey,
      ),
      isNull,
    );
  });

  test('rejects bad json, schema, channel, host, scheme, and asset name', () {
    expect(tryParseUpdateManifest('nope', publicKeyHex: _testPubKey), isNull);
    expect(tryParseUpdateManifest('[]', publicKeyHex: _testPubKey), isNull);
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'schema': 2,
          'channel': 'android',
          'version': '1.0.0',
          'build': 1,
          'asset_name': 'app-release.apk',
          'download_url': _apk,
          'sha256': _shaAbc,
          'signature': _sigAndroid0203,
        }),
        publicKeyHex: _testPubKey,
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'channel': 'ios',
          'version': '1.0.0',
          'build': 1,
          'asset_name': 'app-release.apk',
          'download_url': _apk,
          'sha256': _shaAbc,
          'signature': _sigAndroid0203,
        }),
        publicKeyHex: _testPubKey,
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'channel': 'windows',
          'version': '0.1.0',
          'build': 1,
          'asset_name': 'muqtaren-cashier-0.1.0-windows-x64-setup.exe',
          'download_url':
              'https://releases.muqtaren.com/windows/muqtaren-cashier-0.1.0-windows-x64-setup.exe',
          'sha256': _shaAbc,
          'signature': _sigWindows0101,
        }),
        expectedChannel: UpdateChannel.android,
        publicKeyHex: _testPubKey,
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'channel': 'android',
          'version': '1.0.0',
          'build': 1,
          'asset_name': 'app-release.apk',
          'download_url':
              'http://releases.muqtaren.com/android/app-release.apk',
          'sha256': _shaAbc,
          'signature': _sigAndroid0203,
        }),
        publicKeyHex: _testPubKey,
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'channel': 'android',
          'version': '1.0.0',
          'build': 1,
          'asset_name': 'app-release.apk',
          'download_url':
              'https://github.com/mmed555/MO7I-Cashier/releases/download/mobile-v1.0.0/app-release.apk',
          'sha256': _shaAbc,
          'signature': _sigAndroid0203,
        }),
        publicKeyHex: _testPubKey,
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'channel': 'android',
          'version': '1.0.0',
          'build': '2',
          'asset_name': 'app-release.apk',
          'download_url': _apk,
          'sha256': _shaAbc,
          'signature': _sigAndroid0203,
        }),
        publicKeyHex: _testPubKey,
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'channel': 'android',
          'version': '1.0.0',
          'build': 1,
          'download_url': _apk,
          'asset_name': 'other.apk',
          'sha256': _shaAbc,
          'signature': _sigAndroid0203,
        }),
        publicKeyHex: _testPubKey,
      ),
      isNull,
    );
    expect(
      tryParseUpdateManifest(
        jsonEncode({
          'channel': 'android',
          'version': '1.0.0',
          'build': 1,
          'asset_name': 'app-release.apk',
          'download_url': '$_apk?token=secret',
          'sha256': _shaAbc,
          'signature': _sigAndroid0203,
        }),
        publicKeyHex: _testPubKey,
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
