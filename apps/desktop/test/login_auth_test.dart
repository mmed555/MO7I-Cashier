import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mo7i_desktop/auth/sanctum_auth.dart';
import 'package:mo7i_desktop/main.dart';

void main() {
  testWidgets('login shows the Arabic server error', (tester) async {
    final auth = SanctumAuthService(
      client: AuthClient(
        baseUrl: 'http://example.test/api',
        httpClient: MockClient((request) async {
          return http.Response.bytes(
            utf8.encode(jsonEncode({'message': 'بيانات الدخول غير صحيحة'})),
            401,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      ),
      store: MemorySanctumSessionStore(),
    );

    await tester.pumpWidget(Mo7iMerchantApp(auth: auth));
    await tester.pump();
    await tester.enterText(find.byType(TextField).at(0), 'merchant@example.com');
    await tester.enterText(find.byType(TextField).at(1), 'wrong-password');
    await tester.tap(find.text('تسجيل الدخول'));
    await tester.pump();
    await tester.pump();

    expect(find.text('بيانات الدخول غير صحيحة'), findsOneWidget);
    expect(find.text('دخول التاجر'), findsOneWidget);
  });
}
