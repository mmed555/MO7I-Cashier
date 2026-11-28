# خطة: إزالة الـ Mock + ضريبة/عملة من إعدادات المتجر + إصلاح الصلاحيات + فجوات الإطلاق

**الحالة:** بانتظار موافقة التنفيذ  
**الفرع المقترح:** `feat/no-mocks-store-tax-rbac` من أحدث `main` (أو دمج فوق Draft PR #67 بعد المراجعة)  
**القرارات المحسومة (grill):**

1. **الضريبة:** كل تاجر يختار من إعدادات متجره: نسبة VAT + وضع الحساب (`inclusive` | `exclusive`). افتراضي حسب العملة: EGP → 14% exclusive، SAR → 15% inclusive.
2. **الصلاحيات:** طبقة دور (`cashier` / `admin` / `manager` / …) + مصفوفة `ActionPermission` مزروعة وموصولة بالواجهة والـ API — بدون إعادة اختراع RBAC من الصفر.
3. **الـ Mock:** لا صفحة إدارة/POS/تسويق أسعار تعرض بيانات ثابتة كأنها حقيقة؛ إما API حقيقي أو empty state.
4. **PIN:** يبقى موثّقاً كـ «غير مفعّل كبوابة دخول» (لا تفعيل بوابة PIN في هذه الخطة) — مطابق [`docs/verification/employees-pin-pos-status.md`](../verification/employees-pin-pos-status.md).

---

## الهدف

جعل لوحة التاجر وPOS والتسويق تعتمد على بيانات المستأجر الحقيقية، مع إعداد ضريبة/عملة واحد، وصلاحيات تمنع الكاشير من الإدارة وتسمح بمصفوفة أدوار قابلة للتعديل.

```mermaid
flowchart TD
  subgraph storeSettings [StoreSettings]
    Currency[tenants.currency]
    VatRate[tenants.vat_rate]
    VatMode[tenants.vat_mode]
  end
  SettingsUI[admin/settings] --> storeSettings
  storeSettings --> POS[POS tax calc]
  storeSettings --> PriceCheck[price-checker]
  storeSettings --> Quotes[quotations]
  storeSettings --> FormatMoney[formatMoney everywhere]
  APIs[Laravel domain APIs] --> AdminPages[admin pages no INITIAL_]
  RoleGate[user_type + store_manager] --> Routes
  ActionMatrix[ActionPermission seed] --> RoleUI[admin roles UI]
  ActionMatrix --> ActionMW[ActionPermissionMiddleware]
```

---

## المرحلة 0 — تحضير

- فرع جديد من `main` محدّث؛ لا دفع مباشر لـ `main`.
- تحديث [`GLOSSARY.md`](../../GLOSSARY.md): `StoreVatRate`, `StoreVatMode`, `ActionPermission`.
- ADR قصير في `docs/adr/` إن لزم لقرار inclusive/exclusive كمصدر حقيقة على `tenants`.

---

## المرحلة 1 — عملة + ضريبة من إعدادات المتجر

### Backend

- Migration على `tenants`:
  - `vat_rate` decimal(5,2) nullable → يُملأ عند الإنشاء/التحديث
  - `vat_mode` enum/string: `inclusive` | `exclusive`
- توسيع [`StoreSettingsController`](../../apps/backend/app/Http/Controllers/Api/StoreSettingsController.php):
  - `show`/`update` يعيدان ويحفظان `currency`, `vat_rate`, `vat_mode`
  - عند حفظ `currency` فقط دون VAT: إن كانت القيم فارغة طبّق الافتراضي (EGP→14 exclusive، SAR→15 inclusive)
- Validation: `vat_rate` 0–100؛ `vat_mode` in allowed؛ العملات كما هي (`ALLOWED_CURRENCIES`)
- Helper مشترك PHP (مثلاً `App\Support\VatCalculator`) لـ inclusive/exclusive يُستخدم في اختبارات Feature؛ POS الحالي على الويب يبقى مصدر الحساب في الواجهة لكن بنفس الصيغة

### Frontend

- توسيع [`apps/web/src/lib/store-currency.ts`](../../apps/web/src/lib/store-currency.ts) → `store-settings` (أو hook مشترك): `currencyCode`, `vatRate`, `vatMode`, `format`, `calcTax(amount)`
- [`apps/web/src/app/admin/settings/page.tsx`](../../apps/web/src/app/admin/settings/page.tsx): حقول VAT حقيقية مربوطة بـ PUT (إزالة `defaultValue="14"` الميت)
- استبدال كل hardcode `0.15` / `1.15` / «15%» / «ر.س» الثابت في:
  - [`admin/pos/page.tsx`](../../apps/web/src/app/admin/pos/page.tsx)
  - [`admin/sales/price-checker/page.tsx`](../../apps/web/src/app/admin/sales/price-checker/page.tsx)
  - عروض الأسعار والمرتجعات وأي breakdown ضريبي في الواجهة الإدارية
- نصوص الواجهة: «شامل الضريبة» / «غير شامل» حسب `vat_mode`

### تحقق

- Feature test: تحديث إعدادات → `show` يعيد القيم
- Unit/frontend logic: `calcTax(100)` يعطي النتيجة الصحيحة للوضعين

---

## المرحلة 2 — إزالة كل الـ Mock من صفحات الإدارة

**القاعدة:** لا `INITIAL_*` كمحتوى ظاهر؛ الحالة الابتدائية `[]` + loading + empty state عربي. الكتابة عبر API الموجود.

| الصفحة | ملف | API المستهدف |
|--------|-----|--------------|
| لوحة التاجر | `admin/page.tsx` | ملخص جديد `GET /api/reports/dashboard-summary` (أو تجميع من `ReportEngine` + treasury + inventory alerts) — **لا أرقام ثابتة** |
| المنتجات | `admin/products/page.tsx` | `GET/POST /api/products` (+ endpoints موجودة للمنتجات) |
| التصنيفات | `admin/products/categories/page.tsx` | API تصنيفات المنتجات إن وُجد؛ وإلا endpoint CRUD ناقص يُضاف على نفس نمط المخزون |
| الباركود/طابور طباعة | `admin/products/barcodes/page.tsx` | طابور من منتجات المستأجر أو empty؛ لا منتجات وهمية |
| المبيعات | `admin/sales/page.tsx` | `GET /api/sales/invoices` |
| فواتير المشتريات | `admin/purchases/invoices/page.tsx` | `PurchaseInvoiceController` |
| مرتجعات المشتريات | `admin/purchases/returns/page.tsx` | `PurchaseReturnController` |
| الموردون | `admin/suppliers/page.tsx` | `SupplierController` |
| مدفوعات الموردين | `admin/suppliers/payments/page.tsx` | `SupplierPaymentController` |
| المخازن | `admin/inventory/warehouses/page.tsx` | `WarehouseController` |
| التحويلات | `admin/inventory/transfers/page.tsx` | `StockTransferController` |
| الجرد | `admin/inventory/audits/page.tsx` | `StockAuditController` |
| الهالك | `admin/inventory/waste/page.tsx` | `DamagedGoodsController` |

- مسح أي `INITIAL_*` متبقٍ بـ grep قبل إغلاق المرحلة.
- توحيد رموز العملة عبر hook الإعدادات (لا «ج.م» / «ر.س» ثابتة في صفحات مربوطة).

### تحقق

- فتح كل صفحة أعلاه بحساب manager على بيانات الـ seeder: تظهر بيانات حقيقية أو empty، لا أسماء منتجات وهمية ثابتة.
- `npm run typecheck` + build web عند الحاجة.

---

## المرحلة 3 — الصلاحيات (دور + مصفوفة)

### Backend

- توسيع [`EnsureStoreManager`](../../apps/backend/app/Http/Middleware/EnsureStoreManager.php): رفض `user_type === cashier` (موجود) + توثيق أن `admin`/`manager` يمرّان؛ عدم كسر `super_admin`.
- تطبيق `store_manager` على مجموعات المسارات الإدارية الحساسة الناقصة (تقارير، أدوار، إعدادات، موردين، مشتريات، مخزون إداري) مع الإبقاء على مسارات POS/مبيعات الكاشير مفتوحة للكاشير.
- Seeder جديد (مثلاً `ActionPermissionSeeder`) يزرع لكل دور افتراضي (`Store Admin`, `Cashier`, `Accountant`) صفوف `action_permissions` (`pos.sale`, `pos.void`, `products.manage`, `settings.manage`, `reports.view`, …).
- ربط [`PermissionController`](../../apps/backend/app/Http/Controllers/Api/PermissionController.php) / UI الأدوار بحيث القراءة/الكتابة تعمل على المصفوفة المزروعة.
- `ActionPermissionMiddleware` على مسارات حساسة مختارة (void فاتورة، تعديل أسعار، إعدادات).

### Frontend

- Sidebar / حراسة مسار: إخفاء روابط الإدارة عن `cashier`؛ توجيه `/admin` للكاشير إلى `/admin/pos` إن لم يكن مسموحاً بالوحة.
- صفحة الأدوار/الصلاحيات: تحميل وحفظ من API الحقيقي؛ لا مفاتيح وهمية غير محفوظة.
- رسائل 403 عربية موجودة تُعرض في الواجهة عند الرفض.

### تحقق

- Feature: كاشير → 403 على `PUT /api/store/settings` و `GET` أدوار الإدارة.
- Manager → 200 على نفس المسارات.
- كاشير يستطيع `POST /api/sales/invoices` ضمن وردية.

---

## المرحلة 4 — فجوات الإطلاق من تشخيص 5-ب

مرجع: [`docs/verification/muqtarin-cashier-5b-diagnosis.md`](../verification/muqtarin-cashier-5b-diagnosis.md)

1. **لوحة KPI حقيقية** — تُنفَّذ ضمن المرحلة 2 (dashboard-summary).
2. **VAT موحّد** — المرحلة 1.
3. **باقات التسويق:** `GET /api/public/plans` من `subscription_plans`؛ [`SaaSPricing.tsx`](../../apps/web/src/components/saas/SaaSPricing.tsx) يجلب من API؛ إزالة أسعار/إحصائيات وهمية أو استبدالها بعدّادات حقيقية/حذف الأرقام.
4. **تاريخ انتهاء الاشتراك:** دالة تنسيق واحدة `formatSubscriptionEnd`؛ جدول + درج Super-Admin يستخدمان نفس المصدر `tenants.subscription_expires_at`.
5. **Redaction المسارات:** توسيع `ErrorLogController::redactSecrets` لاستبدال مسارات `vendor|storage|apps` بـ `[REDACTED_PATH]` + اختبار وحدة.
6. **PIN:** خارج التنفيذ — الإبقاء على التوثيق الحالي فقط.

---

## المرحلة 5 — تحقق وتسليم

- `npm run typecheck`
- اختبارات Laravel ذات الصلة (StoreSettings, permissions, redact, public plans)
- اختبارات sync/desktop إن لم تُمس (تأكيد عدم الانكسار)
- تحديث Draft PR أو PR جديد بالقالب الإلزامي + Mermaid + RTL notes
- **لا دمج ذاتي؛ لا تحديث PM2 إلا بعد إذن صريح**

---

## خارج النطاق (صريح)

- تغيير كلمات مرور / هويات الديمو
- تغيير CNAME / casher.app paths / tunnel DNS
- تفعيل بوابة PIN على POS
- إعادة تصميم الهوية البصرية (تمت في PR السابق)
- إسقاط جداول أو reset إنتاجي

---

## ترتيب التنفيذ المقترح (تذاكر متوازية بعد الموافقة)

1. Tax+Currency settings (حجب للـ POS/صفحات الضريبة)
2. RBAC seed + middleware gates (مستقل نسبياً)
3. Mock→API sweep بالمجال (products / sales / purchases+suppliers / inventory / dashboard)
4. Public plans + subscription date format + path redaction
5. Verification + PR

---

## معايير القبول

- [ ] grep لا يُظهر `INITIAL_PRODUCTS|INITIAL_INVOICES|INITIAL_WAREHOUSES|…` مستخدمة كبيانات عرض
- [ ] تغيير العملة/الضريبة من الإعدادات ينعكس فوراً في POS وفحص السعر
- [ ] كاشير لا يصل لإعدادات/أدوار/تقارير إدارية؛ المدير يصل
- [ ] SaaSPricing يعرض أسعار من DB
- [ ] سجل الأخطاء في Super-Admin بلا مسارات `/var/www/...`
- [ ] typecheck أخضر؛ اختبارات Feature الجديدة خضراء
