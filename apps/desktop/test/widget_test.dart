import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mo7i_desktop/auth/sanctum_auth.dart';
import 'package:mo7i_desktop/main.dart';

void main() {
  testWidgets('login shell shows MUQTAREN brand', (tester) async {
    final auth = createMerchantAuth(
      baseUrl: 'http://example.test/api',
      deviceName: 'mo7i_test',
      store: MemorySanctumSessionStore(),
      client: AuthClient(
        baseUrl: 'http://example.test/api',
        httpClient: MockClient((request) async => http.Response('{}', 401)),
      ),
    );

    await tester.pumpWidget(Mo7iMerchantApp(auth: auth));
    await tester.pump();
    expect(find.textContaining('مُقْتَرِن'), findsWidgets);
    expect(find.text('دخول التاجر'), findsOneWidget);
    expect(find.text('تسجيل الدخول'), findsOneWidget);
    expect(find.textContaining('تجريبي'), findsNothing);
  });
}
