import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:muqtaren_admin/muqtaren_admin.dart';

void main() {
  testWidgets('merchant login mirrors web brand copy and form', (tester) async {
    final email = TextEditingController();
    final password = TextEditingController();

    await tester.pumpWidget(
      MaterialApp(
        home: MerchantLoginView(
          emailController: email,
          passwordController: password,
          onSubmit: () {},
          error: 'تعذر الاتصال بالخادم',
        ),
      ),
    );

    expect(find.text('مُقْتَرِن'), findsOneWidget);
    expect(find.text('حساب التاجر'), findsOneWidget);
    expect(find.text('تسجيل الدخول'), findsWidgets);
    expect(find.text('لوحة التاجر جاهزة عندما تكون أنت جاهزاً'), findsOneWidget);
    expect(find.text('تعذر الاتصال بالخادم'), findsOneWidget);
    expect(find.text('البريد الإلكتروني'), findsOneWidget);
    expect(find.text('كلمة المرور'), findsOneWidget);
  });
}
