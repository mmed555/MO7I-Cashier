import 'package:flutter_test/flutter_test.dart';
import 'package:mo7i_updates/src/channel.dart';
import 'package:mo7i_updates/src/discovery.dart';
import 'package:mo7i_updates/src/manifest.dart';
import 'package:mo7i_updates/src/prompt.dart';
import 'package:mo7i_updates/src/version.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  final offer = UpdateOffer(
    channel: UpdateChannel.android,
    manifest: UpdateManifest(
      version: parseReleaseVersion('0.2.0', 4)!,
      downloadUrl: Uri.parse(
        'https://github.com/mmed555/MO7I-Cashier-releases/releases/download/mobile-v0.2.0/app-release.apk',
      ),
      notes: 'إصلاح درج النقدية',
    ),
  );

  testWidgets('rtl prompt puts download on the reading start and dismisses', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) {
            return TextButton(
              onPressed: () => showSoftUpdatePrompt(context, offer),
              child: const Text('open'),
            );
          },
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();

    expect(find.text('تحديث متاح'), findsOneWidget);
    expect(find.textContaining('0.2.0'), findsOneWidget);
    expect(find.textContaining('بناء 4'), findsOneWidget);
    expect(find.text('إصلاح درج النقدية'), findsOneWidget);

    final download = tester.getCenter(find.text('تنزيل التحديث'));
    final later = tester.getCenter(find.text('لاحقاً'));
    expect(download.dx, greaterThan(later.dx));

    await tester.tap(find.text('لاحقاً'));
    await tester.pumpAndSettle();
    expect(find.text('تحديث متاح'), findsNothing);
  });

  testWidgets('barrier dismiss returns dismiss', (tester) async {
    late BuildContext saved;
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) {
            saved = context;
            return const SizedBox.shrink();
          },
        ),
      ),
    );
    final pending = showSoftUpdatePrompt(saved, offer);
    await tester.pumpAndSettle();
    await tester.tapAt(const Offset(8, 8));
    await tester.pumpAndSettle();
    expect(await pending, UpdatePromptAction.dismiss);
  });
}
