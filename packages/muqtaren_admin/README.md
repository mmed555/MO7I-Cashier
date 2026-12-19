# muqtaren_admin

Shared Flutter merchant admin UI for `apps/mobile` and `apps/desktop` (ADR 0028).

- Dashboard hub reads `GET /api/reports/dashboard-summary` through `ReportsClient`.
- Catalog, sales, customers, treasury, employees, reports, settings, storefront, and POS screens that were duplicated in both apps live here.
- Products section: الأصناف (create/edit), التصنيفات, الباركود, حركة المخزون, تواريخ الصلاحية.
- Inventory section: مؤشرات النواقص والتسوية, المخازن وأرصدتها, التحويلات, الجرد, الهدر.
- Sales section: فواتير، فاتورة إدارية، وردية، معلقة، مرتجعات، فحص سعر، مطبخ، خدمات رقمية.
- Delivery, purchases, treasury depth (مصروفات، درج، إغلاق وردية), and accounting (دليل، يومية، قوائم) use the existing Laravel APIs.
- Marketing section: العروض (إنشاء وتفعيل واحتساب)، الكوبونات، الولاء، عروض الأسعار، واتساب (إعدادات، حملات، قوالب، سجل).
- Maintenance section: تذاكر الصيانة (قائمة وتفاصيل وحالة وقطع غيار)، استلام جهاز، فحص الضمان وتسجيل الشهادات والمطالبات وسياسات الضمان.
- Storefront themes: سوق الثيمات (تثبيت مجاني)، النسخ المثبتة (تفعيل وتخصيص مسودة/نشر/معاينة)، رفع حزمة zip خاصة.
- App-local: `main`, auth/session storage, Drift open + sync badge. Desktop print and drawer stay in `apps/desktop`.

```bash
cd packages/muqtaren_admin && flutter pub get && flutter analyze && flutter test
```
