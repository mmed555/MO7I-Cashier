# 09 — الثغرات عالية الخطورة المؤكدة (Confirmed High Findings)

> **إجمالي الثغرات عالية الخطورة المؤكدة بعد التحقق المستقل (Phase 6):** **8 ثغرات** (`MO7I-SEC-008`, `MO7I-SEC-011`–`MO7I-SEC-014`, `MO7I-SEC-016`–`MO7I-SEC-018`)  
> **ملاحظة المراجعة المستقلة:**
> - `MO7I-SEC-008` صُنِّف **High منفردًا** (لأنه يتطلب مستخدمًا مصادقًا داخل المتجر نفسه)، ويرتفع أثره إلى **Critical** عند ربطه بـ `MO7I-SEC-001`.
> - `MO7I-SEC-015` (تشغيل Next.js بصلاحية `root`) خُفِّض إلى **Medium منفردًا** (راجع `medium.md`) لأنه عامل تضخيم ما بعد الاختراق ويتطلب ثغرة RCE منفصلة.

---

## MO7I-SEC-008

```text
Finding ID: MO7I-SEC-008
Title: Low-Privilege Operational Fraud Across Customer AR, Delivery COD Custody, and Loyalty Point Minting (auth:sanctum-Only Endpoints)
Status: Confirmed
Severity: High (Escalates to Critical if chained with MO7I-SEC-001)
Evidence Label: [measured]
CVSS 4.0: 8.6 (CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:L/VI:H/VA:N/SC:N/SI:L/SA:N)
CWE: CWE-862 (Missing Authorization) / CWE-639 (IDOR) / CWE-840 (Business Logic Errors)
OWASP Category: OWASP API5:2023 (BFLA) / OWASP API1:2023 (BOLA)

Affected Component: Backend (Customers, Delivery COD, Loyalty Modules)
Affected File: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/Api/CustomerController.php, apps/backend/app/Http/Controllers/Api/DeliveryController.php, apps/backend/app/Http/Controllers/Api/LoyaltyPointController.php
Affected Line: routes/api.php:199, 397, 550-551; CustomerController.php:278-337, 365-493; DeliveryController.php:443-594, 814-863; LoyaltyPointController.php:60-83
Affected Function / Class: CustomerController::{update,collect}(), DeliveryController::{driverOrders,driverUpdateStatus,updateOrderStatus}(), LoyaltyPointController::earn()
Affected Endpoint / Route: PUT /api/customers/{id}, POST /api/customers/{id}/collect, GET /api/delivery/driver/orders, POST /api/delivery/driver/orders/{id}/status, POST /api/loyalty/earn
Lower-Trust Principal (Attacker Role): Cashier or Delivery Driver inside a tenant
Crossed Trust Boundary: TB-04 -> TB-07 (Low-Privilege Staff -> Customer AR, Other Drivers' COD Custody, Loyalty Points)
Affected Principal / Tenant: Tenant AR balances, delivery COD reconciliation, and loyalty point liability

Plain Arabic Explanation:
تسمح ثلاث نقاط محمية بتسجيل الدخول فقط (`auth:sanctum`) دون صلاحيات وظيفية لأي كاشير أو مندوب توصيل بـ: (1) تعديل الرصيد الافتتاحي لعميل أو منحه خصمًا دائمًا بنسبة 100% أو تسجيل تحصيل وهمي بطريقة `wallet` دون خصم فعلي، (2) الاطلاع على طلبات مناديب آخرين والاستيلاء على طلب دفع عند الاستلام (COD) لمندوب آخر وتصفير المبلغ المحصّل (`cod_collected: 0`) لمنع تسجيل العهدة، و(3) إصدار كميات غير محدودة من نقاط الولاء لأي عميل بمبلغ إنفاق مزعوم دون فاتورة مبيعات فعلية.

Where & Why:
1. `PUT /api/customers/{id}` (`CustomerController.php:278-337`) تحت `auth:sanctum` فقط، ويسمح بتعديل `opening_balance`, `balance_type` (مع تعديل فوري لـ `current_balance` بلا قيد محاسبي)، و`discount_percentage` حتى `100`، و`credit_limit`/`credit_status`. كما يسمح `collect()` (الأسطر 365–493) بـ `payment_method: 'wallet'` دون خصم رصيد محفظة.
2. `GET /api/delivery/driver/orders` و`POST /api/delivery/driver/orders/{id}/status` (`DeliveryController.php:814-863`) تحت `auth:sanctum` فقط؛ الأول يقبل `delivery_agent_id` عشوائيًا من الطلب (ويعود إلى `DeliveryAgent::first()` عند غيابه)، والثاني يستدعي `updateOrderStatus()` مباشرة دون التحقق أن الطلب مُسند للمندوب المصادق، ويسمح بتمرير `cod_collected: 0` عند تسليم الطلب (`delivered`) ما يجمّد الحالة نهائيًا دون إضافة المبلغ إلى `current_cash_balance`.
3. `POST /api/loyalty/earn` (`LoyaltyPointController.php:60-83`) تحت `auth:sanctum` فقط ويعتمد كليًا على `amount_spent` المرسَل من العميل مع `sales_invoice_id` اختياري وغير مدقق ودون منع تكرار.

Evidence:
- إثبات PHPUnit المعزول (`test_f08_f09_t2_03_low_priv_customer_discount_delivery_cod_hijack_loyalty_mint_and_saqr_leak` في `phpunit-security-verification.log`):
  - كاشير عدّل عميلًا عبر `PUT /api/customers/{id}` بـ `opening_balance: 5000, balance_type: 'credit', discount_percentage: 100` (`200 OK`).
  - مندوب A عدّل حالة طلب COD بقيمة 2,500 ريال مُسند للمندوب B عبر `POST /api/delivery/driver/orders/{orderB}/status` مع `cod_collected: 0` (`200 OK`، وبقي `agentB.current_cash_balance === 0`).
  - مندوب A استدعى `POST /api/loyalty/earn` بـ `amount_spent: 100000` بدون فاتورة (`201 Created`) فتم إصدار نقاط الولاء فورًا.

Source -> Sink:
Authenticated Cashier/Driver request -> auth:sanctum-only route -> CustomerController / DeliveryController / LoyaltyPointController -> Direct AR/COD/Loyalty mutation.

Existing Protections Checked:
توجد قواعد تحقّق من صحة الحقول (`validate()`), لكنها لا تتحقق من الصلاحيات الوظيفية ولا من ملكية المندوب للطلب ولا من وجود فاتورة فعلية لنقاط الولاء.

Attack Scenario (Safe / Bounded):
يمنح كاشير حسابًا مقربًا خصمًا دائمًا 100% ورصيدًا دائنًا، أو يصفّر مندوب توصيل عهدة COD لطلب سُلِّم نقدًا، أو يُصدر لنفسه/لعميل مئات الآلاف من نقاط الولاء ويستبدلها بخصومات.

Blast Radius & Business Impact:
اختلاس نقدي مباشر في عهدة التوصيل، تآكل الذمم المدينة للعملاء بلا أثر محاسبي، واستنزاف قيمة المبيعات عبر نقاط الولاء والخصومات الدائمة.

Fix:
1. ربط `PUT /api/customers/{id}` (أو على الأقل حقول الرصيد/الحد الائتماني/نسبة الخصم) بصلاحية `can_action:customers_manage_credit` وفصل تعديل الرصيد عبر قيد تسوية محاسبي، والتحقق من رصيد المحفظة وخصمه فعليًا عند `collect(wallet)`.
2. ربط `driverOrders` و`driverUpdateStatus` بحساب `DeliveryAgent` المرتبط حصريًا بـ `auth()->id()`، ومنع تعديل طلب لا يخص المندوب، والتحقق عند `status = delivered` من تطابق `cod_collected` مع `cod_amount` المطلوب (أو تقييد التباين بموافقة مشرف).
3. حصر `POST /api/loyalty/earn` بالنظام الداخلي/مديري الصلاحية (`can_action:loyalty_manage`) أو اشتراط `sales_invoice_id` مدفوع غير مكرر مع حساب النقاط على الخادم من قيمة الفاتورة الفعلية فقط.

Retest & Regression Test:
إضافة اختبارات PHPUnit تثبت: (1) منع الكاشير من تعديل `opening_balance`/`discount_percentage`، (2) منع المندوب A من عرض أو تحديث طلب المندوب B أو تصفير COD، و(3) منع المندوب/الكاشير من سكّ نقاط ولاء بدون فاتورة صالحة.

Priority: High

Fix Prompt:
On a dedicated branch, enforce strict authorization and financial integrity on CustomerController, DeliveryController, and LoyaltyPointController:
- Allowed files: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/Api/CustomerController.php, apps/backend/app/Http/Controllers/Api/DeliveryController.php, apps/backend/app/Http/Controllers/Api/LoyaltyPointController.php, apps/backend/tests/Feature/Security/OperationalFraudSecurityTest.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Protect customer credit/balance/discount fields behind explicit manager/credit permission and require actual wallet debit on wallet collections.
  2. Resolve delivery agent strictly from authenticated user in `driverOrders` and `driverUpdateStatus`, enforce order ownership, and validate `cod_collected` against expected COD amount with row locks.
  3. Restrict `POST /api/loyalty/earn` to authorized roles or verified unpaid-points `sales_invoice_id` with server-calculated points and idempotency.
  4. Add PHPUnit tests verifying all three scenarios return 403/422.
```

---

## MO7I-SEC-011

```text
Finding ID: MO7I-SEC-011
Title: Unauthenticated Cross-Tenant Exposure of Tenant Slugs, Encrypted API Keys, Stripe/Paymob IDs, and User Emails via GET /api/feedbacks
Status: Confirmed
Severity: High
Evidence Label: [measured]
CVSS 4.0: 8.7 (CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:L/SI:N/SA:N)
CWE: CWE-200 (Exposure of Sensitive Information) / CWE-213 (Exposure of Sensitive Information Due to Incompatible Policies)
OWASP Category: OWASP API3:2023 (BOPLA) / OWASP A01:2021

Affected Component: Backend (Feedback API & Tenant Model)
Affected File: apps/backend/routes/api.php, apps/backend/app/Models/Scopes/TenantScope.php, apps/backend/app/Http/Controllers/Api/FeedbackController.php, apps/backend/app/Models/Tenant.php
Affected Line: routes/api.php:133; TenantScope.php:53-54; FeedbackController.php:21-42, 76-85; Tenant.php:15-30
Affected Function / Class: FeedbackController::{index,show}(), Tenant model serialization
Affected Endpoint / Route: GET /api/feedbacks, GET /api/feedbacks/{id}
Lower-Trust Principal (Attacker Role): Unauthenticated Internet visitor
Crossed Trust Boundary: TB-01 -> TB-02 (Public Internet -> All Tenants' Metadata & Internal Config)
Affected Principal / Tenant: Every tenant that has submitted at least one feedback record

Plain Arabic Explanation:
مسار عرض الاقتراحات والملاحظات العام (`GET /api/feedbacks`) متاح للإنترنت دون تسجيل دخول ومعفي من عزل المتاجر، ويعيد مع كل ملاحظة الكائن الكامل لجدول المتجر (`tenant`) والمستخدم (`user`)! وبسبب غياب قائمة `$hidden` في نموذج `Tenant`، يكشف المسار أسماء النطاقات المختصرة لجميع المتاجر (`slug` — التي تغذّي مباشرة ثغرة `MO7I-SEC-001`)، وإعدادات `nova_settings` (بما فيها المفاتيح المشفرة `api_key_encrypted` وروابط `base_url`)، وإعدادات `whatsapp_settings`، ومعرفات `stripe_customer_id`/`paymob_order_id`، وبريد ملاك المتاجر.

Where & Why:
المسار عام في `routes/api.php:133` ومستثنى من `TenantScope` في `TenantScope.php:53-54`. يستدعي `FeedbackController::index()` العلاقة `with(['tenant', 'user'])` دون تحديد أعمدة (`select`), ولا يعرّف `Tenant.php` أي مصفوفة `$hidden`.

Evidence:
- إثبات PHPUnit المعزول (`test_t1_03_unauthenticated_feedbacks_dumps_all_tenants_and_encrypted_api_keys` في `phpunit-security-verification.log`):
  - طلب `GET /api/feedbacks` بدون مصادقة أعاد `200 OK` متضمنًا `secret-tenant-slug` و`cus_victim_999` و`api_key_encrypted` و`ceo@victim-tenant.test`.

Source -> Sink:
Unauthenticated GET /api/feedbacks -> TenantScope bypass -> FeedbackController::index() -> Eager-loaded raw Tenant & User JSON -> HTTP 200.

Existing Protections Checked:
نموذج `User` يخفي `password` و`remember_token`، والمفاتيح داخل `nova_settings` مشفرة بـ `Crypt`، لكن `slug` و`email` و`stripe_customer_id` و`base_url` و`whatsapp_settings` وتشفير المفاتيح نفسه مكشوفة جميعها للعلن دون مصادقة.

Attack Scenario (Safe / Bounded):
يجمع مهاجم غير مسجل عبر طلب واحد لـ `GET /api/feedbacks` قائمة `slug` و`domain` لجميع المتاجر النشطة وبريد ملاكها لاستخدامها مباشرة في استغلال `MO7I-SEC-001` وهجمات التصيد/التخمين.

Blast Radius & Business Impact:
تعداد شامل لعملاء المنصة (Tenants)، كشف البنية التحتية للتكاملات والفوترة، وتسهيل استهداف المتاجر عالية القيمة في هجمات السلسلة.

Fix:
1. تعريف `$hidden` صريحة في `app/Models/Tenant.php` لحجب `nova_settings`, `whatsapp_settings`, `stripe_customer_id`, `stripe_subscription_id`, `paymob_order_id`, وأي حقول فوترية أو سرية.
2. في `FeedbackController::{index,show}()`: إزالة تحميل علاقة `tenant` و`user` الخام أو إسقاطها إلى الحقول العامة فقط (مثل `author_name` المختصر أو `store_name` فقط)، وتقييد المسار بالمستخدمين المصادقين إذا لم يكن مخصصًا لخارطة طريق عامة.

Retest & Regression Test:
إضافة اختبار PHPUnit يثبت أن `GET /api/feedbacks` لا يعيد مطلقًا `slug`, `nova_settings`, `whatsapp_settings`, `stripe_customer_id`, `paymob_order_id`, أو بريد المستخدمين.

Priority: High

Fix Prompt:
On a dedicated branch, remediate unauthenticated Tenant/User data exposure in FeedbackController and Tenant model:
- Allowed files: apps/backend/app/Models/Tenant.php, apps/backend/app/Http/Controllers/Api/FeedbackController.php, apps/backend/routes/api.php, apps/backend/tests/Feature/Security/FeedbackExposureTest.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Add `$hidden` to `Tenant` model excluding `nova_settings`, `whatsapp_settings`, `stripe_customer_id`, `stripe_subscription_id`, `paymob_order_id`, and internal billing/config keys.
  2. Project only minimal public fields in `FeedbackController::index()` and `show()` (never eager-load raw `tenant` or `user` models).
  3. Add PHPUnit regression tests asserting sensitive keys are absent from responses.
```

---

## MO7I-SEC-012

```text
Finding ID: MO7I-SEC-012
Title: Unauthenticated Product & Product-Family Catalog Endpoints Leak Purchase Costs, Wholesale Margins, Stock Levels, and Hidden/Inactive Products
Status: Confirmed
Severity: High
Evidence Label: [measured]
CVSS 4.0: 7.5 (CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N)
CWE: CWE-200 (Exposure of Sensitive Information) / CWE-285 (Improper Authorization)
OWASP Category: OWASP API3:2023 (BOPLA)

Affected Component: Backend (Catalog API)
Affected File: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/ProductController.php, apps/backend/app/Http/Controllers/Api/ProductFamilyController.php
Affected Line: routes/api.php:11-17; ProductController.php:168-177, 219-229, 279-293, 302-326, 727-750; ProductFamilyController.php:29-121
Affected Function / Class: ProductController::{index,show}(), ProductFamilyController::{index,show}()
Affected Endpoint / Route: GET /api/products, GET /api/products/{id}, GET /api/product-families, GET /api/product-families/{id}
Lower-Trust Principal (Attacker Role): Unauthenticated Internet visitor or competitor
Crossed Trust Boundary: TB-01 -> TB-02 (Public Storefront Visitor -> Internal Commercial Cost & Hidden Inventory Data)
Affected Principal / Tenant: All tenants on the platform

Plain Arabic Explanation:
نقاط قراءة المنتجات (`GET /api/products` و`GET /api/product-families`) متاحة للعموم دون تسجيل دخول وتُعيد بيانات تجارية داخلية حساسة للغاية تشمل سعر الشراء (`purchase_price`) وأسعار الجملة (`wholesale_price`, `half_wholesale_price`) والحد الأدنى للسعر (`min_price`) والكميات الدقيقة في المخزون، كما تعيد حتى المنتجات المخفية أو المعطّلة (`is_active = false` أو `show_in_store = false`).

Where & Why:
المسارات في `routes/api.php:11-17` موضوعة خارج `auth:sanctum` لخدمة واجهة المتجر العام، لكن الـ Controllers تُرجع سجلات `Product` الخام دون إخفاء أعمدة التكلفة التجارية وعند غياب المصادقة لا تفرض شرط `is_active = true` و`show_in_store = true`.

Evidence:
- إثبات PHPUnit المعزول (`test_t1_05_unauthenticated_products_endpoint_leaks_purchase_price_and_hidden_items` في `phpunit-security-verification.log`):
  - طلب `GET /api/products` غير مصادق لمتجر أعاد `200 OK` متضمنًا منتجًا مخفيًا غير نشط (`is_active: false, show_in_store: false`) مع حقول `purchase_price`, `wholesale_price`, `min_price`, `stock_quantity`.

Source -> Sink:
Unauthenticated GET /api/products (with tenant Host/Slug) -> ProductController::index() -> Unprojected Eloquent Product JSON -> Commercial secrets exposed.

Existing Protections Checked:
`PublicStorefrontController` يحجب بعض الحقول في مسارات `/api/public/storefront/*`، لكن المسارات الداخلية `GET /api/products` و`GET /api/product-families` بقيت مفتوحة دون مصادقة ودون فلترة.

Attack Scenario (Safe / Bounded):
يسحب أي منافس غير مسجل عبر طلب `GET /api/products` قائمة التكاليف الحقيقية وهوامش الربح والمخزون والمنتجات غير المطروحة للبيع لأي متجر يعمل على المنصة.

Blast Radius & Business Impact:
كشف الأسرار التجارية وهوامش الربح ومخزون جميع المتاجر للمنافسين والعملاء، مما يضر بثقة التجار بالمنصة.

Fix:
1. نقل `GET /api/products*` و`GET /api/product-families*` إلى داخل `auth:sanctum` (وخدمة المتجر العام حصريًا عبر مسارات `/api/public/storefront/*` المعقّمة).
2. أو على الأقل، عند عدم المصادقة (أو للمستخدمين بلا صلاحية `products_view_cost`)، فرض تصفية صارمة `where('is_active', true)->where('show_in_store', true)` وحجب `purchase_price`, `wholesale_price`, `half_wholesale_price`, `min_price`, `cost_price`, `stock_quantity` عبر API Resource صريح.

Retest & Regression Test:
إضافة اختبار PHPUnit يثبت أن الطلب غير المصادق لا يحصل على أي حقل تكلفة (`purchase_price`/`wholesale_price`/`min_price`) ولا يرى منتجات مخفية أو غير نشطة.

Priority: High

Fix Prompt:
On a dedicated branch, protect product cost margins and hidden items from unauthenticated catalog access:
- Allowed files: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/ProductController.php, apps/backend/app/Http/Controllers/Api/ProductFamilyController.php, apps/backend/tests/Feature/Security/PublicCatalogExposureTest.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Require `auth:sanctum` on internal `/api/products*` and `/api/product-families*` endpoints (or strictly project public-only fields and filter `is_active = true` & `show_in_store = true` when unauthenticated, while gating cost fields on an explicit permission even for authenticated cashiers).
  2. Add PHPUnit tests confirming unauthenticated requests cannot see `purchase_price`, `wholesale_price`, `min_price`, or hidden/inactive products.
```

---

## MO7I-SEC-013

```text
Finding ID: MO7I-SEC-013
Title: Missing Role Authorization on Saqr Voice Tools and Internal Document PDF Printing Exposes Vault Balances, Profits, and Supplier Purchase Invoices
Status: Confirmed
Severity: High
Evidence Label: [measured]
CVSS 4.0: 7.5 (CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N)
CWE: CWE-862 (Missing Authorization)
OWASP Category: OWASP API5:2023 (BFLA) / OWASP ASI02 (Tool Misuse)

Affected Component: Backend (Saqr Voice AI + Print Engine)
Affected File: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/Api/SaqrVoiceController.php, apps/backend/app/Services/Saqr/SaqrVoiceToolService.php, apps/backend/app/Http/Controllers/Api/PrintController.php, apps/backend/app/Services/Printing/DocumentDataBuilder.php
Affected Line: routes/api.php:111-118, 769-774; SaqrVoiceController.php:105-145; SaqrVoiceToolService.php:20-58, 99-120; PrintController.php:24-33, 42-96; DocumentDataBuilder.php:776-800
Affected Function / Class: SaqrVoiceController::executeTool(), SaqrVoiceToolService::execute(), PrintController::downloadPdf()
Affected Endpoint / Route: POST /api/saqr/voice/tool, GET /api/print/{documentType}/{id}/pdf
Lower-Trust Principal (Attacker Role): Cashier or Delivery Driver (authenticated low-privilege tenant user)
Crossed Trust Boundary: TB-04 -> TB-07 & TB-11 (Low-Privilege Staff -> Executive Financial Reports, Vault Balances & Supplier Costs)
Affected Principal / Tenant: Tenant financial confidentiality

Plain Arabic Explanation:
يستطيع أي موظف محدود الصلاحيات (مثل كاشير أو مندوب توصيل) تجاوز صلاحيات التقارير والخزينة والمشتريات عبر نقطتين محميتين بـ `auth:sanctum` فقط: (1) استدعاء أدوات المساعد الصوتي صقر (`POST /api/saqr/voice/tool`) لسحب رصيد الخزينة الكامل والأرباح التقديرية وديون العملاء وتقارير الشذوذ، و(2) استدعاء نقطة طباعة المستندات (`GET /api/print/{documentType}/{id}/pdf`) لتنزيل فواتير الشراء من الموردين (شاملة أسعار التكلفة) وتقارير Z-Report كاملة.

Where & Why:
1. جميع مسارات `/api/saqr/voice/*` (`routes/api.php:769-774`) تتحقق فقط من `auth:sanctum` وميزة الباقة (`SaqrVoicePlanGate`)، ولا تفحص دور المستخدم أو `can_action:*` قبل تنفيذ `sales_summary`, `treasury_balance`, `customer_debts`, `anomalies` في `SaqrVoiceToolService`.
2. نقطة `GET /api/print/{documentType}/{id}/pdf` (`routes/api.php:111-118`) تقبل أي `documentType` (`purchase_invoice`, `purchase_return`, `z_report`, `quotation`, `maintenance_receipt`) تحت `auth:sanctum` فقط دون ربط كل نوع مستند بصلاحيته المقابلة.

Evidence:
- إثبات PHPUnit المعزول (`test_f08_f09_t2_03_low_priv_customer_discount_delivery_cod_hijack_loyalty_mint_and_saqr_leak` في `phpunit-security-verification.log`):
  - كاشير استدعى `POST /api/saqr/voice/tool` بـ `action: "treasury_balance"` وحصل على `200 OK` متضمنًا الرصيد السري للخزنة الرئيسية `777777`.
- تحقق الكود (Phase 6 Verifier): تأكيد غياب فحص الأدوار في `PrintController.php:42-96` و`SaqrVoiceController.php:105-145`.

Source -> Sink:
Cashier/Driver Bearer Token -> `auth:sanctum`-only route -> SaqrVoiceToolService::execute() / PrintController::downloadPdf() -> Full financial KPIs, vault totals & supplier invoices returned.

Existing Protections Checked:
`SaqrVoicePlanGate` يتحقق من اشتراك المتجر في ميزة الصوت فقط، و`PrintController` يتحقق من نطاق `tenant_id` فقط — ولا يتحقق أي منهما من صلاحيات الموظف.

Attack Scenario (Safe / Bounded):
يستعرض موظف كاشير أو سائق إجمالي السيولة النقدية في الخزائن والأرباح اليومية وأسعار الموردين السرية عبر استدعاء مباشر لـ `/api/saqr/voice/tool` و`/api/print/purchase_invoice/{id}/pdf`.

Blast Radius & Business Impact:
تجاوز شامل لصلاحيات RBAC الإدارية وكشف الأرباح، رصيد الخزينة، وتكاليف الموردين لكافة الموظفين الأدنى رتبة.

Fix:
1. تطبيق جدول خرائط صلاحيات إلزامي في `SaqrVoiceToolService::execute()` يربط كل أداة بصلاحيتها الفعلية (مثل `treasury_balance` ← `treasury_view`، `sales_summary`/`anomalies` ← `reports_view`، `customer_debts` ← `customers_view`) وتقييد بدء الجلسة بالأدوار المصرح لها.
2. تطبيق جدول خرائط صلاحيات في `PrintController::downloadPdf()` حسب `documentType` (`purchase_invoice`/`purchase_return` ← `purchases_view`، `z_report` ← `reports_view`، `sales_invoice` ← `pos_sell` أو `sales_view` مع التحقق من ملكية الفاتورة/الوردية).

Retest & Regression Test:
إضافة اختبارات PHPUnit تثبت إرجاع `403` عند استدعاء كاشير/سائق لـ `treasury_balance` أو `sales_summary` عبر Saqr أو تنزيل `purchase_invoice`/`z_report` عبر `/api/print/*`.

Priority: High

Fix Prompt:
On a dedicated branch, enforce per-action RBAC in SaqrVoiceToolService and PrintController:
- Allowed files: apps/backend/app/Http/Controllers/Api/SaqrVoiceController.php, apps/backend/app/Services/Saqr/SaqrVoiceToolService.php, apps/backend/app/Http/Controllers/Api/PrintController.php, apps/backend/tests/Feature/Security/VoiceAndPrintRbacTest.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Map every Saqr voice tool action to its required `can_action` permission and return 403 when unauthorized.
  2. Map every `documentType` in `PrintController` (`purchase_invoice`, `purchase_return`, `z_report`, `quotation`, etc.) to its corresponding RBAC permission before building/rendering the PDF.
  3. Add PHPUnit regression tests for cashier and driver roles.
```

---

## MO7I-SEC-014

```text
Finding ID: MO7I-SEC-014
Title: Multi-Vector SSRF (Nova BYOK, WebPush), Outbound Platform Secret Exfiltration (Saqr/Wasender), and Unscoped Public Disk Read in DocumentDataBuilder
Status: Confirmed
Severity: High
Evidence Label: [measured]
CVSS 4.0: 8.3 (CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:H/VI:L/VA:N/SC:H/SI:N/SA:N)
CWE: CWE-918 (SSRF) / CWE-200 (Secret Exfiltration) / CWE-22 (Improper Path Scoping)
OWASP Category: OWASP API7:2023 (SSRF) / OWASP A10:2021

Affected Component: Backend (Nova AI Client, Notifications WebPush, SuperAdmin Settings Test, WhatsApp Wasender, PDF DocumentDataBuilder)
Affected File: apps/backend/app/Http/Controllers/Api/StoreSettingsController.php, apps/backend/app/Services/Nova/{NovaTenantSettingsService,OpenAiCompatibleClient}.php, apps/backend/app/Http/Controllers/SuperAdmin/SaqrSettingsTestController.php, apps/backend/app/Services/WhatsApp/Providers/WasenderProvider.php, apps/backend/app/Services/Notifications/WebPushService.php, apps/backend/app/Services/Printing/DocumentDataBuilder.php
Affected Line: StoreSettingsController.php:72; NovaTenantSettingsService.php:41-48; OpenAiCompatibleClient.php:38-66; SaqrSettingsTestController.php:98-171; WasenderProvider.php:451-473; WebPushService.php:80-125; DocumentDataBuilder.php:1416-1473
Affected Function / Class: OpenAiCompatibleClient::chat(), SaqrSettingsTestController::testText(), WasenderProvider::testCredentials(), WebPushService::send(), DocumentDataBuilder::localImageToDataUri()
Affected Endpoint / Route: PUT /api/store/settings (nova_base_url), POST /api/nova/chat, POST /api/notifications/push/subscribe, POST /api/super-admin/saqr/test-text, POST /api/super-admin/whatsapp/test-credentials, POST /api/invoice-templates/preview-pdf
Lower-Trust Principal (Attacker Role): Tenant Store Manager (Nova BYOK), any authenticated user (WebPush / DocumentDataBuilder), or `support`/`billing` staff (via MO7I-SEC-003 for platform secret exfiltration)
Crossed Trust Boundary: TB-08 -> Internal VPS Loopback / External Attacker Collector / Cross-Tenant Storage Disk
Affected Principal / Tenant: Internal VPS services, Platform API keys (`nova_api_key`, `WASENDER_PERSONAL_ACCESS_TOKEN`), and `public` storage disk files

Plain Arabic Explanation:
توجد خمس نقاط خروج شبكي وقراءة تخزين غير محمية بشكل كافٍ: (1) يمكن لمدير أي متجر توجيه `nova_base_url` نحو خدمات الـ VPS الداخلية (مثل `127.0.0.1`) واسترجاع أول 200 حرف من استجابة الخطأ عبر `OpenAiCompatibleClient`، (2) يمكن لأي مستخدم مصادق تسجيل رابط `https://` مخصص في إشعارات `WebPush` وإجبار الخادم على الاتصال به وتوليد توقيع VAPID JWT له مع اتباع إعادة التوجيه، (3) تسمح أداة اختبار إعدادات صقر (`testText`) وأداة اختبار `Wasender` بإرسال مفتاح المنصة السري المحفوظ (`nova_api_key` أو `WASENDER_PERSONAL_ACCESS_TOKEN`) إلى رابط خارجي يحدده المستدعي (ومكشوف لموظفي `support`/`billing` عبر `MO7I-SEC-003`)، و(4) تقرأ `DocumentDataBuilder::localImageToDataUri()` أي ملف نسبي على قرص `public` دون حصره داخل مجلد المتجر `tenants/{tenant_id}/`.

Where & Why:
1. `StoreSettingsController.php:72` يتحقق من `nova_base_url` كـ `nullable|string|max:500` فقط، و`OpenAiCompatibleClient.php:38-66` يرسل الطلب بلا `RemoteUrlSecurityGuard` ويعرض أول 200 حرف من جسم الخطأ.
2. `SaqrSettingsTestController::testText()` (الأسطر 98–171) يقبل `base_url` خارجيًا من الطلب وعند فراغ `api_key` يسقط تلقائيًا إلى `nova_api_key` المخزّن ويبعثه في ترويسة `Authorization: Bearer` إلى خادم المستدعي! بالمثل `WasenderProvider.php:451-473` يرسل `WASENDER_PERSONAL_ACCESS_TOKEN` إلى `wasenderBaseUrl()` القابل للتغيير.
3. `WebPushService.php:80-125` يتحقق فقط من `https` دون حظر عناوين IP الخاصة/الداخلية ومع السماح بإعادة التوجيه (يتطلب تفعيل VAPID).
4. `DocumentDataBuilder::localImageToDataUri()` (الأسطر 1416–1473) يقرأ أي مسار نسبي على `Storage::disk('public')` دون إلزام بادئة `tenants/{$tenant->id}/` (مع ملاحظة أن `tenants/` و`catalog/` مخدومة بالفعل عبر `/api/media` لكن أي ملفات أخرى خارج هاتين البادئتين على قرص `public` تصبح مقروءة وتُضمَّن كـ Data URI في PDF).

Evidence:
- إثبات PHPUnit المعزول (`test_t4_01_t4_02_custom_html_css_sanitizer_bypass_and_cross_tenant_storage_read` في `phpunit-security-verification.log`): استدعاء `DocumentDataBuilder::localImageToDataUri()` نجح في قراءة ملف تابع لمتجر آخر خارج سياق المتجر الحالي وتحويله إلى Base64 Data URI.
- تحقق الكود (Phase 6 Verifier): تأكيد جميع النقاط الخمس بالأسطر الدقيقة المذكورة أعلاه.

Source -> Sink:
Caller URL (`nova_base_url`, `endpoint`, `base_url`) or storage path -> Unvalidated HTTP client / `Storage::disk('public')->get()` -> Internal network probe, secret exfiltration in `Authorization` header, or out-of-scope public disk read.

Existing Protections Checked:
`RemoteUrlSecurityGuard` موجود بالفعل في المشروع (ويُستخدم في استيراد الصور) لكنه لم يُطبَّق على `OpenAiCompatibleClient` أو `WebPushService` أو `SaqrSettingsTestController`.

Attack Scenario (Safe / Bounded):
يضبط مدير متجر `nova_base_url` على عنوان خدمة داخلية لاستكشاف منافذ الـ VPS وقراءة رسائل الخطأ؛ أو يستخدم موظف `support` نقطة `testText` لتوجيه `nova_api_key` الخاص بالمنصة إلى خادم HTTPS يتحكم به وسرقة المفتاح.

Blast Radius & Business Impact:
استكشاف شبكة الخادم الداخلية (SSRF)، سرقة مفاتيح الذكاء الاصطناعي وواتساب المركزية للمنصة وتحميل المنصة فواتير ضخمة، وتجاوز عزل ملفات التخزين في محرك PDF.

Fix:
1. تمرير كافة الروابط الصادرة في `OpenAiCompatibleClient` و`WebPushService` و`SaqrSettingsTestController` و`WasenderProvider` عبر `RemoteUrlSecurityGuard` المحصّن (انظر `MO7I-SEC-022`) مع تعطيل `allow_redirects` وحصر `WebPushService` في قائمة نطاقات Push المعتمدة (FCM, Mozilla, Apple, Windows WNS) وحظر `http://` في `nova_base_url`.
2. في `SaqrSettingsTestController` و`WasenderProvider`: **عدم إرسال المفتاح المخزّن أبدًا** إذا تم تمرير `base_url` مخصص يختلف عن الرابط المحفوظ (أو حصر `base_url` في قائمة بيضاء لمزودي الخدمة المعتمدين وحصر النقطتين بـ `super_admin:owner`).
3. في `DocumentDataBuilder::localImageToDataUri()`: إلزام بادئة المسار `tenants/{$tenantId}/` أو `catalog/` فقط ورفض أي مسار خارج نطاق المتجر الحالي.

Retest & Regression Test:
إضافة اختبارات PHPUnit تثبت: (1) رفض عناوين Loopback/RFC1918 في `nova_base_url` و`WebPush`, (2) رفض إرسال `nova_api_key` المخزّن عند تغيير `base_url` في `testText`, و(3) رفض قراءة ملفات خارج `tenants/{currentTenant}/` في `DocumentDataBuilder`.

Priority: High

Fix Prompt:
On a dedicated branch, close SSRF, outbound secret exfiltration, and unscoped storage read across Nova, WebPush, Saqr/Wasender tests, and DocumentDataBuilder:
- Allowed files: apps/backend/app/Services/Nova/{NovaTenantSettingsService,OpenAiCompatibleClient}.php, apps/backend/app/Http/Controllers/SuperAdmin/SaqrSettingsTestController.php, apps/backend/app/Services/WhatsApp/Providers/WasenderProvider.php, apps/backend/app/Services/Notifications/WebPushService.php, apps/backend/app/Services/Printing/DocumentDataBuilder.php, apps/backend/tests/Feature/Security/SsrfAndStorageScopeTest.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Validate `nova_base_url` and `WebPush` endpoints through `RemoteUrlSecurityGuard` (HTTPS only, no private/loopback IPs, no redirects; allowlist official WebPush hosts for WebPush).
  2. Never fall back to stored `nova_api_key` or `WASENDER_PERSONAL_ACCESS_TOKEN` when the caller supplies a custom `base_url`.
  3. Enforce `tenants/{$tenantId}/` (or explicit shared `catalog/`) prefix in `DocumentDataBuilder::localImageToDataUri()`.
  4. Add PHPUnit regression tests covering all vectors.
```

---

## MO7I-SEC-016

```text
Finding ID: MO7I-SEC-016
Title: Authentication & RBAC Hardening Breakdown (Reserved Role-Name Escalation, Unthrottled Auth/PIN, Fraud-Guard Lockout Bypass, Non-Expiring Tokens, Missing Reset Revocation & Plaintext OTP Logs)
Status: Confirmed
Severity: High
Evidence Label: [measured]
CVSS 4.0: 8.4 (CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:N/SC:N/SI:N/SA:N)
CWE: CWE-269 / CWE-307 (Improper Restriction of Excessive Authentication Attempts) / CWE-613 (Insufficient Session Expiration) / CWE-532 (Insertion of Sensitive Information into Log File)
OWASP Category: OWASP API2:2023 (Broken Authentication) / OWASP A07:2021

Affected Component: Backend (Auth, RBAC, Supervisor Override, OTP Logging)
Affected File: apps/backend/routes/api.php, apps/backend/app/Models/Role.php, apps/backend/app/Http/Controllers/Api/PermissionController.php, apps/backend/app/Http/Controllers/Api/EmployeeController.php, apps/backend/app/Http/Controllers/Api/PasswordResetController.php, apps/backend/config/sanctum.php, apps/backend/app/Providers/AppServiceProvider.php
Affected Line: routes/api.php:139-143, 415, 474, 498; Role.php:64-68; PermissionController.php:415-466, 849-958, 991-1065; EmployeeController.php:528-569; PasswordResetController.php:105-108; config/sanctum.php:53; AppServiceProvider.php:97-127
Affected Function / Class: Role::hasActionPermission(), PermissionController::{storeRole,updateRole,authorizeSupervisorOverride}(), PasswordResetController::reset(), EmployeeController::verifyPin()
Affected Endpoint / Route: POST /api/auth/{login,verify-otp,forgot-password,reset-password}, POST /api/employees/verify-pin, POST /api/rbac/supervisor-overrides/authorize, POST /api/permissions/supervisor-override, POST/PUT /api/permissions/roles
Lower-Trust Principal (Attacker Role): Unauthenticated attacker (brute-force), Cashier (PIN/lockout bypass), or Role Manager (`settings_manage_roles`)
Crossed Trust Boundary: TB-03 & TB-04 (Auth & POS RBAC Enforcement)
Affected Principal / Tenant: All tenant accounts, supervisors, and store owners

Plain Arabic Explanation:
تتجمع ست ثغرات جوهرية تضعف منظومة المصادقة والصلاحيات: (1) يستطيع من يملك صلاحية إدارة الأدوار فقط إنشاء أو إعادة تسمية دوره إلى `"Store Admin"` أو `"Super Admin"` فيحصل تلقائيًا على صلاحية شاملة (Wildcard) لكل النظام! (2) جميع نقاط تسجيل الدخول، OTP، استعادة كلمة المرور، والتحقق من رمز PIN السريع (4 أرقام فقط مخزّنة كنص واضح وتُطابَق على مستوى كل موظفي المتجر دفعة واحدة) خالية تمامًا من تحديد معدل الطلبات (`throttle`)، (3) يمكن لكاشير تجاوز قفل الـ Fraud Guard لمحاولات PIN المشرف الفاشلة ببساطة بحذف حقل `cashier_id` من الطلب، (4) توكنات Sanctum لا تنتهي صلاحيتها أبدًا (`expiration => null`) ولا تُلغى التوكنات القديمة عند إعادة تعيين كلمة المرور، و(5) تُحفظ رموز 2FA OTP كنص واضح داخل `whatsapp_message_logs.message_body`.

Where & Why:
1. `Role::hasActionPermission()` (`Role.php:64-68`) يمنح `true` لجميع الصلاحيات بمجرد تطابق `$this->name_en` مع `'Super Admin'` أو `'Store Admin'`، بينما لا يمنع `PermissionController::{storeRole,updateRole}()` (الأسطر 415–466) استخدام هذه الأسماء المحجوزة.
2. `routes/api.php:139-143, 415, 474, 498` لا تطبق أي وسيط `throttle` على مسارات المصادقة وOTP وPIN وSupervisor Override؛ كما أن `users.pin_code` مخزّن كنص واضح ويُبحث عبر كل مشرفي المتجر (10,000 احتمال فقط لرمز من 4 أرقام).
3. `PermissionController.php:849, 873-886, 991-1000` يقرأ `cashier_id` من مدخل الطلب (`$validated['cashier_id']`) بدل `auth()->id()`، فإذا حذفه الكاشير يتخطى فحص `shift_locked` وتسجيل تنبيه الاحتيال `FraudAlert`.
4. `config/sanctum.php:53` يضبط `'expiration' => null`؛ و`PasswordResetController.php:105-108` يحدّث كلمة المرور دون `$user->tokens()->delete()` (كما يسجل رابط الإعادة الكامل في اللوج عند `mail.default === 'log'`).
5. `AppServiceProvider.php:97-127` يسجّل نص رسائل الـ OTP كاملةً في `whatsapp_message_logs.message_body` (المقروءة لأي مستخدم يصل لسجل رسائل واتساب).

Evidence:
- إثبات PHPUnit المعزول (`test_t2_08_supervisor_override_lockout_bypass_by_omitting_cashier_id` و`test_t2_09_password_reset_does_not_revoke_existing_sanctum_tokens` في `phpunit-security-verification.log`):
  - بعد قفل وردية كاشير عبر `FraudAlert (shift_locked)`, أدّى تكرار طلب `POST /api/rbac/supervisor-overrides/authorize` دون إرسال `cashier_id` إلى تجاوز القفل بالكامل.
  - بعد نجاح `POST /api/auth/reset-password`, بقي التوكن المسروق السابق يعيد `200 OK` على `/api/user`.
- تحقق الكود (Phase 6 Verifier): تأكيد تصعيد `"Store Admin"` وغياب `throttle` في جميع المسارات المذكورة.

Source -> Sink:
Unthrottled Auth/PIN requests / Omitted `cashier_id` / Reserved `name_en` -> Auth/PermissionController/Role -> Brute-force PIN compromise, lockout bypass, persistent stolen session, or full store admin escalation.

Existing Protections Checked:
آلية `FraudAlert` لقفل الوردية موجودة لكنها معطّلة بسبب الثقة بـ `cashier_id` من العميل، ومطابقة PIN لا تستخدم تجزئة (`Hash`) ولا `throttle`.

Attack Scenario (Safe / Bounded):
يقوم كاشير بحذف `cashier_id` وتجربة رموز PIN ذات 4 أرقام بسرعة لعدم وجود `throttle` حتى يطابق PIN أي مشرف في المتجر؛ أو يحافظ مهاجم على وصول دائم عبر توكن Sanctum لا ينتهي حتى بعد أن يغيّر الضحية كلمة مروره.

Blast Radius & Business Impact:
اختراق حسابات المشرفين والمستخدمين بسهولة، استمرار وصول المهاجمين بعد تغيير كلمة المرور، وتصعيد صلاحيات مدير الأدوار إلى صلاحيات المالك الكاملة.

Fix:
1. في `Role`: استبدال الفحص المعتمد على الاسم (`name_en === 'Store Admin'`) بعمود نظامي محمي غير قابل للتعديل من API (`is_system_admin` أو `slug` محجوز) وحظر حجز الأسماء النظامية في `PermissionController`.
2. تطبيق `throttle` صارم على جميع مسارات المصادقة وOTP وReset وPIN وSupervisor Override (مثل `throttle:5,1` لكل IP + حساب/متجر)، وتجزئة `users.pin_code` باستخدام `Hash::make`، وربط التحقق بمعرف المشرف المستهدف بدل البحث العشوائي عبر كل المتجر.
3. أخذ `cashier_id` في `PermissionController` حصريًا من `auth()->id()`، وحظر قبول أي Override Token موسوم بالاحتيال.
4. ضبط `sanctum.expiration` (مثل `480` دقيقة لـ POS مع آلية Refresh، أو 60 دقيقة للسوبر أدمن)، واستدعاء `$user->tokens()->delete()` فورًا عند نجاح `PasswordResetController::reset()` وتغيير كلمة المرور، وإخفاء/تنقيح رمز الـ OTP قبل الحفظ في `whatsapp_message_logs.message_body` (استبداله بـ `******`).

Retest & Regression Test:
إضافة اختبارات PHPUnit تثبت: (1) رفض إنشاء/تعديل دور باسم `Store Admin` أو `Super Admin`، (2) إرجاع `429` بعد تجاوز حد محاولات الدخول/PIN، (3) فرض قفل الوردية عبر `auth()->id()` حتى عند حذف `cashier_id`، (4) إبطال التوكنات القديمة بـ `401` بعد `reset-password`، و(5) عدم ظهور نص الـ OTP في `whatsapp_message_logs`.

Priority: High

Fix Prompt:
On a dedicated branch, harden authentication, RBAC role names, supervisor override lockouts, token lifecycle, and OTP log redaction:
- Allowed files: apps/backend/routes/api.php, apps/backend/app/Models/Role.php, apps/backend/app/Http/Controllers/Api/{PermissionController,EmployeeController,PasswordResetController}.php, apps/backend/config/sanctum.php, apps/backend/app/Providers/AppServiceProvider.php, apps/backend/tests/Feature/Security/AuthRbacHardeningTest.php.
- Forbidden files: Do not touch lockfiles or unrelated POS modules.
- Requirements:
  1. Remove name_en-based wildcard grant from Role::hasActionPermission() (use immutable system role flag) and reject reserved names in PermissionController.
  2. Add `throttle` middleware to all auth, OTP, password reset, verify-pin, and supervisor override endpoints; always derive `cashier_id` from `auth()->id()` in supervisor overrides.
  3. Set finite `sanctum.expiration`, revoke all tokens on password reset (`$user->tokens()->delete()`), never log plaintext reset URLs/tokens, and redact OTP codes before persisting to `whatsapp_message_logs`.
  4. Add PHPUnit tests covering all controls.
```

---

## MO7I-SEC-017

```text
Finding ID: MO7I-SEC-017
Title: Platform Resource Abuse, Quota Bypasses, Unauthenticated Storefront Stock Depletion, and Zip Bomb Memory Exhaustion DoS
Status: Confirmed
Severity: High
Evidence Label: [measured]
CVSS 4.0: 7.8 (CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:M/VA:H/SC:L/SI:M/SA:H)
CWE: CWE-400 (Uncontrolled Resource Consumption) / CWE-409 (Improper Handling of Highly Compressed Data) / CWE-770
OWASP Category: OWASP API4:2023 (Unrestricted Resource Consumption)

Affected Component: Backend (Storefront Orders, WhatsApp, Saqr Voice, Theme/Media ZIP Imports, Coupons & Digital Services)
Affected File: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/Api/{PublicStorefrontController,WhatsAppController,CouponController,DigitalServiceController,DigitalWalletController}.php, apps/backend/app/Services/WhatsApp/WhatsAppAntiBanGuard.php, apps/backend/app/Services/Saqr/{SaqrVoiceSessionService,SaqrVoicePlanGate}.php, apps/backend/app/Services/StorefrontThemes/StorefrontThemePackageValidator.php, apps/backend/app/Http/Controllers/ProductController.php
Affected Line: routes/api.php:106; PublicStorefrontController.php:327-494; WhatsAppController.php:667-727; WhatsAppAntiBanGuard.php:72, 165-167; SaqrVoiceSessionService.php:66-208; SaqrVoicePlanGate.php:148-154; StorefrontThemePackageValidator.php:111-168; ProductController.php:1369-1413; CouponController.php; DigitalServiceController.php; DigitalWalletController.php
Affected Function / Class: PublicStorefrontController::createOrder(), WhatsAppController::send(), SaqrVoiceSessionService::{startSession,finishSession}(), StorefrontThemePackageValidator::validate(), ProductController::bulkImportMedia()
Affected Endpoint / Route: POST /api/public/storefront/orders, POST /api/whatsapp/send, POST /api/saqr/voice/session/{start,finish}, POST /api/storefront/themes/upload, POST /api/products/bulk-import-media, POST /api/coupons/redeem, POST /api/digital-services/execute, POST /api/digital-wallets/top-up
Lower-Trust Principal (Attacker Role): Unauthenticated Internet visitor (storefront orders) or authenticated tenant user/manager
Crossed Trust Boundary: TB-01 & TB-07 -> Platform Shared Quotas, Central WhatsApp Session, Tenant Inventory & Server RAM
Affected Principal / Tenant: All tenants' stock integrity, Platform central WhatsApp number reputation, ElevenLabs/AI billing, and VPS PHP-FPM availability

Plain Arabic Explanation:
توجد مجموعة من ثغرات استنزاف الموارد وتجاوز الحصص وتعطيل الخدمة المؤكدة: (1) يستطيع زائر غير مسجل استنزاف مخزون أي متجر — حتى لو كان متجرًا موقوفًا (`is_active = false`) أو لمنتج مخفي — وإنشاء آلاف فواتير المبيعات المكتملة عبر `POST /api/public/storefront/orders` دون أي تحديد معدل، (2) يستطيع مدير أي متجر إرسال `message_type: "otp"` لتجاوز قائمة الحظر (`opt-out`) وحماية منع الحظر (`AntiBanGuard`) والاستيلاء على جلسة واتساب المركزية للمنصة (مما يعرّض رقم المنصة الرئيسي للحظر)، (3) يمكن استهلاك دقائق Saqr Voice بلا حدود بعدم استدعاء `finishSession` لأن الحصة الشهرية تحسب `duration_seconds` فقط (كما أن `finishSession` يفتقر لفحص ملكية المستخدم)، (4) تحميل ملف مضغوط ZIP متضخم (Zip Bomb) يستهلك ذاكرة PHP-FPM بالكامل في مساري الثيمات واستيراد صور المنتجات، و(5) تخطي تحقق السلة في `coupons/redeem` وغياب RBAC وعزل `shift_id` في `DigitalServiceController` وتضخيم رصيد غير مدعوم في `DigitalWalletController::topUp`.

Where & Why:
1. `PublicStorefrontController::createOrder()` (`routes/api.php:106`, الأسطر 327–494): بلا مصادقة وبلا `throttle`، ولا يتحقق من `$tenant->is_active` أو `product->is_active`/`show_in_store`، ولا يضع حدًا أقصى للكمية، وينشئ فورًا `SalesInvoice` بحالة `completed` ويخصم المخزون (`allowNegative: true`).
2. `WhatsAppController::send()` (الأسطر 667–727) + `WhatsAppAntiBanGuard.php:72, 165-167`: يقبل `message_type: "otp"` من العميل؛ ما يتجاوز فحص `WhatsAppOptOut` ومحدّدات الإرسال اليومي ويسقط تلقائيًا إلى جلسات المنصة المركزية (`whereNull('tenant_id')`) عندما لا يملك المتجر جلسة متصلة.
3. `SaqrVoiceSessionService.php:66-208` + `SaqrVoicePlanGate.php:148-154`: يبدأ جلسات صوتية مدفوعة بـ `duration_seconds = 0` بلا حد للجلسات المتزامنة وبلا احتساب للجلسات النشطة غير المغلقة؛ كما أن `finishSession` لا يفرض ملكية المستخدم للجلسة.
4. `StorefrontThemePackageValidator.php:131-158`: يتحقق من تجاوز حجم الملف `$stat['size'] > $this->maxFileBytes` لكنه **ينسى `continue;`** فيقوم السطر 157 بفك ضغط الملف بالكامل في الذاكرة RAM، ولا يوجد حد لعدد الملفات أو إجمالي الحجم بعد فك الضغط؛ وبالمثل يفك `ProductController::bulkImportMedia` (الأسطر 1369–1413) جميع الملفات في الذاكرة بلا أي حدود.
5. `POST /api/coupons/redeem` لا يستدعي `validateCart()`؛ و`DigitalServiceController::executeTransaction` يفتقر لـ RBAC ولا يقيد `shift_id` بالمتجر؛ و`DigitalWalletController::topUp` يسمح برفع الرصيد دون تحقق مقابل مالي.

Evidence:
- إثبات PHPUnit المعزول (`test_t1_06_unauthenticated_storefront_order_depletes_inactive_tenant_and_hidden_product` في `phpunit-security-verification.log`):
  - طلب `POST /api/public/storefront/orders?tenant=<inactiveId>` غير مصادق لمنتج مخفي (`show_in_store = false`) في متجر موقوف (`is_active = false`) نجح بـ `201` وأنشأ `SalesInvoice` بحالة `completed` وخصم المخزون فورًا.
- تحقق الكود (Phase 6 Verifier): تأكيد جميع الحالات الأربع الأخرى بالأسطر الدقيقة المذكورة.

Source -> Sink:
Unthrottled public orders / `message_type: otp` / unclosed voice sessions / crafted ZIP archives -> Inventory depletion, central WhatsApp spam, unbounded ElevenLabs charges, or PHP-FPM OOM crash.

Existing Protections Checked:
`PublicStorefrontController::show()` يفحص `$tenant->is_active` لكن `createOrder()` نسيه؛ `WhatsAppController` يفحص `planGate` لكنه يثق بقيمة `message_type`؛ `StorefrontThemePackageValidator` يفحص حجم الملف لكنه نسي `continue`.

Attack Scenario (Safe / Bounded):
يرسل مهاجم غير مسجل طلبات متتالية على `POST /api/public/storefront/orders` لتصفير مخزون متجر منافس، أو يرسل مستأجر خبيث رسائل تسويقية ضخمة عبر جلسة OTP المركزية للمنصة لتتسبب في حظر رقم WhatsApp الرئيسي الخاص بـ MUQTAREN، أو يرفع أرشيف ZIP عالي الضغط لإسقاط عمال PHP-FPM.

Blast Radius & Business Impact:
توقف خدمة الخادم (DoS) لجميع المتاجر، حظر رقم واتساب المركزي للمنصة، فواتير ElevenLabs مفتوحة، وإفساد مخزون المتاجر العامة.

Fix:
1. في `PublicStorefrontController::createOrder()`: التحقق الصارم من `$tenant->is_active && $tenant->storefront_enabled`، تصفية المنتجات بـ `is_active = true && show_in_store = true`، وضع حد أقصى منطقي للكميات، إنشاء الطلب بحالة `pending` بدل خصم مخزون نهائي قبل التأكيد/الدفع، وتطبيق `throttle:10,1`.
2. في `WhatsAppController::send()`: منع العميل من تعيين `message_type: 'otp'` (حصر مسار `otp` والجلسات المركزية للاستدعاءات الداخلية للنظام فقط).
3. في `SaqrVoiceSessionService` و`SaqrVoicePlanGate`: تقييد الجلسات النشطة المتزامنة (مثل 1 لكل مستخدم/2 لكل متجر)، احتساب المدة المنقضية للجلسات النشطة (`now() - started_at`) أو إغلاقها تلقائيًا بعد مهلة قصيرة ضمن الحصة الشهرية، والتحقق من ملكية المستخدم في `finishSession`.
4. في `StorefrontThemePackageValidator` و`ProductController::bulkImportMedia`: إضافة `continue;` فور رفض الملف، وفرض حدود صارمة قبل فك الضغط لـ `$zip->numFiles` (مثل 200)، وحجم كل ملف، وإجمالي الحجم غير المضغوط (مثل 50MB)، ونسبة الضغط (Compression Ratio <= 100:1) مع القراءة بالتدفق (Streaming).
5. استدعاء `validateCart()` داخل `CouponController::redeem()` داخل Transaction، وإضافة RBAC وتحقق `tenant_id` لـ `shift_id` في `DigitalServiceController` وتقييد `DigitalWalletController::topUp`.

Retest & Regression Test:
إضافة اختبارات PHPUnit تثبت: (1) رفض طلب المتجر العام لمتجر موقوف أو منتج مخفي بـ `403/404/422` وفرض `429`، (2) رفض استخدام الجلسة المركزية عبر `message_type: otp` من واجهة المستخدم، (3) احتساب الجلسات المفتوحة في حصة Saqr ورفض `finishSession` لمستخدم آخر، و(4) رفض ملف ZIP يتجاوز عدد الملفات أو إجمالي الحجم غير المضغوط دون استهلاك الذاكرة.

Priority: High

Fix Prompt:
On a dedicated branch, remediate resource abuse, quota bypasses, storefront stock depletion, and Zip Bombs:
- Allowed files: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/Api/{PublicStorefrontController,WhatsAppController,CouponController,DigitalServiceController,DigitalWalletController}.php, apps/backend/app/Services/WhatsApp/WhatsAppAntiBanGuard.php, apps/backend/app/Services/Saqr/{SaqrVoiceSessionService,SaqrVoicePlanGate}.php, apps/backend/app/Services/StorefrontThemes/StorefrontThemePackageValidator.php, apps/backend/app/Http/Controllers/ProductController.php, apps/backend/tests/Feature/Security/ResourceAbuseAndZipGuardTest.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Require active tenant, active storefront-visible products, quantity caps, `pending` order state, and `throttle` on `POST /api/public/storefront/orders`.
  2. Disallow client-supplied `message_type: 'otp'` in `WhatsAppController::send()` so tenant API calls can never hijack central platform WhatsApp sessions or bypass opt-out/anti-ban.
  3. Enforce concurrent session limits, active-session elapsed-time accounting in `SaqrVoicePlanGate`, and user ownership in `finishSession`.
  4. Fix missing `continue;` in `StorefrontThemePackageValidator`, enforce max entry count, per-file size, cumulative uncompressed size, and compression ratio caps in both theme and bulk-media ZIP imports; fix coupon/digital-service/wallet validation gaps.
  5. Add PHPUnit tests covering all scenarios.
```

---

## MO7I-SEC-018

```text
Finding ID: MO7I-SEC-018
Title: Reachable High-Severity Backend Dependencies (TCPDF Redirect SSRF, Symfony HTTP Foundation Cache-Control ReDoS, Laravel Framework DoS, and SMTP CRLF Injection)
Status: Confirmed
Severity: High
Evidence Label: [measured]
CVSS 4.0: 7.5 (CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:L/VI:L/VA:H/SC:L/SI:N/SA:N)
CWE: CWE-1395 (Dependency on Vulnerable Third-Party Component) / CWE-918 / CWE-1333 (ReDoS)
OWASP Category: OWASP A06:2021 (Vulnerable and Outdated Components)

Affected Component: Backend (Composer Dependencies — apps/backend/composer.lock)
Affected File: apps/backend/composer.lock, apps/backend/composer.json
Affected Line: composer.lock (tecnickcom/tcpdf 6.11.4, symfony/http-foundation v7.4.13, laravel/framework v13.14.0, egulias/email-validator 4.0.4)
Affected Function / Class: TcpdfPdfRenderer (uses tecnickcom/tcpdf), Symfony HttpFoundation Request/Response header parsing, Laravel Framework core, Mail validation
Affected Endpoint / Route: All HTTP API routes (HttpFoundation/Laravel) and PDF rendering routes (TCPDF fallback)
Lower-Trust Principal (Attacker Role): Unauthenticated Internet attacker (ReDoS/DoS) or authenticated tenant user (TCPDF SSRF)
Crossed Trust Boundary: TB-01 & TB-08 (External HTTP Input / PDF HTML -> Vulnerable Runtime Libraries)
Affected Principal / Tenant: Backend API availability and internal network confidentiality

Plain Arabic Explanation:
أظهر الفحص الآلي للاعتماديات (`composer audit` و`osv-scanner`) مع تحليل قابلية الوصول الفعلي (Reachability Analysis في `11-dependency-audit.md`) أربع ثغرات عالية الخطورة قابلة للوصول مباشرة في حزم PHP الإنتاجية: ثغرة SSRF عبر إعادة التوجيه في مكتبة `tecnickcom/tcpdf 6.11.4` المستخدمة في محرك PDF، وثغرة تعطيل خدمة ReDoS في `symfony/http-foundation v7.4.13` (CVSS 8.7 عبر ترويسة `Cache-Control`)، وثغرتي DoS في `laravel/framework v13.14.0`، وثغرة حقن CRLF في `egulias/email-validator 4.0.4`.

Where & Why:
الاعتماديات المثبتة في `apps/backend/composer.lock` متأخرة عن أحدث الإصدارات الأمنية المصحّحة:
- `tecnickcom/tcpdf` (`6.11.4`): متأثر بـ `PKSA-2q83-1815-s24b` (Redirect SSRF) ومستخدم فعليًا في `TcpdfPdfRenderer.php`.
- `symfony/http-foundation` (`v7.4.13`): متأثر بـ `CVE-2026-108082` (CVSS 8.7 ReDoS في تحليل ترويسة `Cache-Control` على كل طلب HTTP وارد).
- `laravel/framework` (`v13.14.0`): متأثر بـ `CVE-2026-142612` و`CVE-2026-142610` (ملاحظة: `CVE-2026-114509` الخاصة بـ `TokenGuard` غير قابلة للوصول ومستبعدة في `10-false-positives.md`).
- `egulias/email-validator` (`4.0.4`): ثغرة حقن أسطر SMTP CRLF عند التحقق من البريد الإلكتروني.

Evidence:
- مخرجات `security-audit/evidence/composer-audit.json` و`osv-scanner.json` وتحليل قابلية الوصول الموثق في `security-audit/11-dependency-audit.md`.

Source -> Sink:
External HTTP Request headers (`Cache-Control`, emails) / PDF template HTML -> Symfony HttpFoundation / Laravel / TCPDF -> CPU exhaustion DoS or Redirect SSRF.

Existing Protections Checked:
تم استبعاد جميع التنبيهات غير القابلة للوصول (مثل `TokenGuard` CVE وثغرات Next.js RCE غير النشطة) بحيث لا يُدرج هنا إلا ما هو قابل للوصول فعليًا في مسارات الإنتاج.

Attack Scenario (Safe / Bounded):
يرسل مهاجم غير مسجل ترويسات `Cache-Control` مصممة لاستغلال ReDoS في `symfony/http-foundation` مما يشل عمال PHP-FPM؛ أو يستغل مستخدم مصادق ثغرة إعادة التوجيه في `tecnickcom/tcpdf` للوصول لموارد داخلية.

Blast Radius & Business Impact:
تعطيل خدمة الـ API لكافة المتاجر (DoS) وتوسيع سطح هجمات SSRF عبر محرك PDF الاحتياطي.

Fix:
تحديث حزم `composer.lock` إلى أحدث الإصدارات المصححة المتوافقة ضمن Laravel 13 (`composer update laravel/framework symfony/http-foundation tecnickcom/tcpdf egulias/email-validator --with-dependencies`) والتحقق من صفريّة التنبيهات الحرجة والعالية عبر `composer audit --locked`.

Retest & Regression Test:
تشغيل `composer audit --working-dir=apps/backend --locked` و`osv-scanner` في خط CI والتحقق من إغلاق جميع التنبيهات القابلة للوصول وتشغيل مجموعة PHPUnit كاملة للتأكد من عدم حدوث تراجع وظيفي.

Priority: High

Fix Prompt:
On a dedicated branch (with explicit approval to update lockfiles), patch reachable High-severity PHP dependencies in apps/backend:
- Allowed files: apps/backend/composer.json, apps/backend/composer.lock.
- Forbidden files: Do not modify business logic controllers or database migrations.
- Requirements:
  1. Upgrade `laravel/framework`, `symfony/http-foundation`, `tecnickcom/tcpdf`, and `egulias/email-validator` to patched versions resolving `PKSA-2q83-1815-s24b`, `CVE-2026-108082`, `CVE-2026-142612`, `CVE-2026-142610`, and SMTP CRLF.
  2. Run `composer audit --locked` and full PHPUnit suite to verify zero reachable Critical/High advisories and zero regressions.
```
