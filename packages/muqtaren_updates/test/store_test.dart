import 'package:flutter_test/flutter_test.dart';
import 'package:muqtaren_updates/src/channel.dart';
import 'package:muqtaren_updates/src/store.dart';
import 'package:muqtaren_updates/src/version.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  test('prefs keep android and windows stamps apart', () async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final store = SharedPrefsUpdateCheckStore(preferences: prefs);
    final at = DateTime.utc(2026, 12, 18);
    await store.markAttempt(UpdateChannel.android, at);
    await store.rememberDismissal(
      UpdateChannel.windows,
      parseReleaseVersion('1.2.0', 5)!,
    );

    expect(await store.lastAttemptAt(UpdateChannel.android), at);
    expect(await store.lastAttemptAt(UpdateChannel.windows), isNull);
    expect((await store.dismissed(UpdateChannel.windows))?.label, '1.2.0+5');
    expect(await store.dismissed(UpdateChannel.android), isNull);
  });
}
