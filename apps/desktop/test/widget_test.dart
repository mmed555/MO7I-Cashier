import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:muqtaren_cashier/auth/sanctum_auth.dart';
import 'package:muqtaren_cashier/main.dart';

void main() {
  testWidgets('login shell shows MUQTAREN brand', (tester) async {
    final auth = createMerchantAuth(
      baseUrl: 'http://example.test/api',
      deviceName: 'muqtaren_test',
      store: MemorySanctumSessionStore(),
      client: AuthClient(
        baseUrl: 'http://example.test/api',
        httpClient: MockClient((request) async => http.Response('{}', 401)),
      ),
    );

    await tester.pumpWidget(MuqtarenMerchantApp(auth: auth));
    await tester.pump();
    expect(find.textContaining('مُقْتَرِن'), findsWidgets);
    expect(find.text('حساب التاجر'), findsOneWidget);
    expect(find.text('تسجيل الدخول'), findsWidgets);
    expect(find.textContaining('تجريبي'), findsNothing);
  });
}
