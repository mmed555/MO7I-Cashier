import 'package:flutter_test/flutter_test.dart';
import 'package:mo7i_desktop/main.dart';

void main() {
  testWidgets('login shell shows MUQTAREN brand', (tester) async {
    await tester.pumpWidget(const Mo7iMerchantApp());
    expect(find.textContaining('مُقْتَرِن'), findsWidgets);
    expect(find.text('تسجيل الدخول'), findsOneWidget);
  });
}
