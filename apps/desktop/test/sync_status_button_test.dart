import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_cashier/sync/merchant_sync_status_button.dart';

void main() {
  testWidgets('sync status shows pending count and requests a flush', (
    tester,
  ) async {
    var taps = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: MerchantSyncStatusButton(
            online: true,
            pendingCount: 2,
            flushing: false,
            onFlush: () => taps += 1,
          ),
        ),
      ),
    );

    expect(find.text('معلّق: 2'), findsOneWidget);
    expect(find.byTooltip('مزامنة الآن'), findsOneWidget);
    await tester.tap(find.byKey(const Key('merchant-sync-flush')));
    expect(taps, 1);
  });

  testWidgets('offline with an empty queue says disconnected', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: MerchantSyncStatusButton(
            online: false,
            pendingCount: 0,
            flushing: false,
            onFlush: null,
          ),
        ),
      ),
    );
    expect(find.text('غير متصل'), findsOneWidget);
  });
}
