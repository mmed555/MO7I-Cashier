import 'package:flutter_test/flutter_test.dart';
import 'package:muqtaren_updates/src/version.dart';

void main() {
  test('version then build, integer compare', () {
    final local = parseReleaseVersion('0.1.9', 9)!;
    final remote = parseReleaseVersion('0.1.10', 1)!;
    expect(remote.isNewerThan(local), isTrue);
    expect(local.isNewerThan(remote), isFalse);

    final same = parseReleaseVersion('0.1.1', 1)!;
    final bumpedBuild = parseReleaseVersion('0.1.1', 2)!;
    expect(bumpedBuild.isNewerThan(same), isTrue);
    expect(same.isNewerThan(same), isFalse);

    final olderVersionHigherBuild = parseReleaseVersion('0.1.0', 99)!;
    expect(olderVersionHigherBuild.isNewerThan(same), isFalse);
  });

  test('empty local build counts as 0', () {
    expect(parseLocalVersion('0.1.1', ''), parseReleaseVersion('0.1.1', 0));
  });

  test('windows four-part product version supplies the build', () {
    expect(parseLocalVersion('0.1.0.4', ''), parseReleaseVersion('0.1.0', 4));
  });

  test('unsplit x.y.z+b is accepted when buildNumber is empty', () {
    expect(parseLocalVersion('0.1.1+2', ''), parseReleaseVersion('0.1.1', 2));
  });

  test('buildNumber wins when the plugin already split on plus', () {
    expect(parseLocalVersion('0.1.0', '2'), parseReleaseVersion('0.1.0', 2));
  });

  test('rejects prerelease, short versions, and bad builds', () {
    expect(parseReleaseVersion('1.0', 1), isNull);
    expect(parseReleaseVersion('1.0.0-beta', 1), isNull);
    expect(parseReleaseVersion('1.0.0', -1), isNull);
    expect(parseLocalVersion('1.0.0', 'beta'), isNull);
    expect(parseLocalVersion('1.0.0+2+3', ''), isNull);
  });
}
