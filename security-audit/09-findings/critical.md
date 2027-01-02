# 09 — الثغرات الحرجة المؤكدة (Confirmed Critical Findings)

> **إجمالي الثغرات الحرجة المؤكدة بعد التحقق المستقل (Phase 6):** **9 ثغرات** (`MO7I-SEC-001`–`MO7I-SEC-007`, `MO7I-SEC-009`, `MO7I-SEC-010`)  
> **ملاحظة المراجعة المستقلة:** تم خفض `MO7I-SEC-008` إلى **High** منفردًا (راجع `high.md`) لأنه يتطلب مستخدمًا مصادقًا داخل المتجر نفسه ولا يعبر حدود المتاجر إلا عند ربطه بـ `MO7I-SEC-001`.  
> **قاعدة القرار:** وجود أي ثغرة `Critical` مفتوحة يفرض حكم **`NO-GO`** وسقف درجة أمان `<= 40/100`.

---

## MO7I-SEC-001

```text
Finding ID: MO7I-SEC-001
Title: Cross-Tenant Context Hijack via Unverified X-Tenant-Slug and X-Tenant-Custom-Domain Headers
Status: Confirmed
Severity: Critical
Evidence Label: [measured]
CVSS 4.0: 9.4 (CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:H/VI:H/VA:L/SC:H/SI:H/SA:N)
CWE: CWE-639 (Authorization Bypass Through User-Controlled Key) / CWE-284 (Improper Access Control)
OWASP Category: OWASP API1:2023 (BOLA) / OWASP A01:2021 (Broken Access Control)

Affected Component: Backend (Laravel 13 API Middleware)
Affected File: apps/backend/app/Http/Middleware/IdentifyTenant.php, apps/backend/app/Http/Middleware/EnsureStoreManager.php, apps/backend/app/Http/Middleware/ActionPermissionMiddleware.php
Affected Line: IdentifyTenant.php:96-145, 268-274; EnsureStoreManager.php:24-64; ActionPermissionMiddleware.php:55-94
Affected Function / Class: IdentifyTenant::handle(), EnsureStoreManager::handle(), ActionPermissionMiddleware::handle()
Affected Endpoint / Route: All tenant-scoped /api/* routes (especially auth:sanctum-only & store_manager-only endpoints)
Lower-Trust Principal (Attacker Role): Authenticated tenant user from Tenant A (even created via public POST /api/auth/signup-trial)
Crossed Trust Boundary: TB-01 -> TB-02 (Tenant A -> Tenant B Data & Operations)
Affected Principal / Tenant: Any active Tenant B on the platform

Plain Arabic Explanation:
يستطيع أي مستخدم مسجّل في متجر معيّن (حتى عبر حساب تجريبي مجاني) قراءة بيانات متجر آخر والكتابة فيها (مثل قائمة العملاء، الخزن، المنتجات، المبيعات) بمجرد إرسال ترويسة HTTP تحتوي على اسم المتجر المختصر (X-Tenant-Slug) أو نطاقه المخصص (X-Tenant-Custom-Domain)، لأن النظام يتحقق من تطابق المتجر فقط عند استخدام رقم المتجر (X-Tenant-ID) وينسى التحقق نفسه في هاتين الترويستين.

Where & Why:
في IdentifyTenant::handle()، تتحقق الخطوة 2 (X-Tenant-ID، الأسطر 96–107) من أن `$user->tenant_id === $headerTenantId` وترفض الطلب بـ 403 TENANT_MISMATCH. لكن الخطوة 2b (X-Tenant-Slug، الأسطر 109–115) والخطوة 2c (X-Tenant-Custom-Domain، الأسطر 118–123) تقومان بحل `$tenant` وتعيينه دون أي مقارنة مع `$user->tenant_id`. وبما أن `$tenant` يصبح غير فارغ، يتم تجاوز الخطوة 3 (Host check، الأسطر 126–145) بالكامل، ثم يُسجَّل معرّف المتجر الضحية في الحاوية `app()->instance('current_tenant_id', $tenant->id)`. بالإضافة إلى ذلك، لا يتحقق EnsureStoreManager من تطابق `$user->tenant_id` مع `current_tenant_id`، بل يسمح بالمرور بناءً على `user_type` (owner/admin/tenant_admin/manager/accountant).

Evidence:
- الكود الفعلي (IdentifyTenant.php:109-123): حل `$tenant` من `X-Tenant-Slug` و`X-Tenant-Custom-Domain` بدون شرط `(string) $user->tenant_id !== (string) $tenant->id`.
- إثبات PHPUnit المعزول (`test_t1_01_cross_tenant_context_hijack_via_slug_and_custom_domain_headers` في `security-audit/evidence/phpunit-security-verification.log`):
  - الطلب الضابط مع `X-Tenant-ID: <TenantB>` أعاد `403 TENANT_MISMATCH`.
  - نفس التوكن مع `X-Tenant-Slug: beta-store` على `GET /api/customers` أعاد `200` وكشف عميل Tenant B.
  - نفس التوكن مع `X-Tenant-Custom-Domain: beta-store.example.com` على `GET /api/treasury/safes` (المحمية بـ `store_manager` و`can_action:treasury_manage`) أعاد `200` وكشف خزنة Tenant B.
  - `POST /api/customers` مع `X-Tenant-Slug: beta-store` أعاد `201` وأنشأ سجلًا داخل `tenant_id = Tenant B`.

Source -> Sink:
HTTP Headers (X-Tenant-Slug / X-Tenant-Custom-Domain) -> IdentifyTenant::handle() -> app()->instance('current_tenant_id', $tenant->id) -> TenantScope::apply() & BelongsToTenant::creating() -> Read/Write records in Tenant B.

Existing Protections Checked:
1. فحص `TENANT_MISMATCH` موجود في فرع `X-Tenant-ID` (الأسطر 99–104) وفرع `Host` (الأسطر 139–144)، لكنه غائب عن فرعي 2b و2c.
2. `ActionPermissionMiddleware` (السطر 60) يصد الأدوار المقيدة بمتجر عبر `(int) $role->tenant_id === $tenantId`، لكنه يتجاوز هذا التحقق للأدوار النظامية (`tenant_id === null`) أو المستخدمين بلا `role_id` ممن لديهم `user_type` مثل `owner`/`admin`/`tenant_admin` (الأسطر 65–94).
3. بعض الـ Controllers مثل `SyncController::batch` و`StoreSettingsController` تتحقق يدويًا من `$user->tenant_id`، لكن الغالبية العظمى من مسارات `/api/*` تعتمد كليًا على `current_tenant_id`.

Attack Scenario (Safe / Bounded):
يسجل المستخدم حسابًا تجريبيًا في متجر A عبر `POST /api/auth/signup-trial`، يحصل على `slug` المتجر المستهدف B (من النطاق الفرعي العام أو من `MO7I-SEC-011`)، ثم يرسل طلبات مصادقًا عليها بتوكن المتجر A مع ترويسة `X-Tenant-Slug: <tenant-b-slug>` لقراءة عملاء وخزن المتجر B أو تعديل بياناته.

Blast Radius & Business Impact:
اختراق كامل لعزل تعدد المستأجرين (Multi-Tenant Isolation) عبر كامل المنصة: كشف بيانات مالية وبيانات عملاء وموردين ورسائل جميع المتاجر المشتركة، وتعديل أو تخريب سجلات متاجر أخرى، مما يمثل خرقًا تنظيميًا وتجاريًا جسيمًا يمنع الإطلاق الإنتاجي.

Fix:
1. نقل فحص التطابق (`!$user->isSuperAdmin() && !$isImpersonating && $user->tenant_id && (int) $user->tenant_id !== (int) $tenant->id`) ليُنفَّذ بشكل إجباري وموحد بعد جميع خطوات تحديد `$tenant` (قبل ربط `current_tenant_id` في الحاوية) بحيث يُرفض أي تباين بـ `403 TENANT_MISMATCH` مهما كان مصدر تحديد المتجر.
2. إضافة تحقق صريح `(int) $user->tenant_id === (int) app('current_tenant_id')` داخل كل من `EnsureStoreManager` و`ActionPermissionMiddleware` كدفاع متعمق (Defense-in-Depth).
3. على مستوى Nginx الإنتاجي، تقييد أو تطبيع ترويسات `X-Tenant-*` القادمة من الإنترنت العام (يُتحقق منه في `MO7I-NV-001`).

Retest & Regression Test:
إضافة اختبارات PHPUnit Feature في `tests/Feature/Security/TenantIsolationTest.php` تتحقق من أن إرسال `X-Tenant-Slug` أو `X-Tenant-Custom-Domain` أو `X-Tenant-ID` أو `Host` لمتجر B باستخدام توكن مستخدم من متجر A (سواء `owner` أو `manager` أو `cashier`) يعيد `403 TENANT_MISMATCH` على عمليات القراءة والكتابة جميعًا.

Priority: Immediate

Fix Prompt:
On a dedicated branch, fix cross-tenant context hijacking in MO7I-Cashier backend:
- Allowed files: apps/backend/app/Http/Middleware/IdentifyTenant.php, apps/backend/app/Http/Middleware/EnsureStoreManager.php, apps/backend/app/Http/Middleware/ActionPermissionMiddleware.php, apps/backend/tests/Feature/Security/TenantIsolationTest.php.
- Forbidden files: Do not modify migrations, lockfiles, frontend files, or unrelated controllers.
- Requirements:
  1. In IdentifyTenant::handle(), enforce a unified post-resolution tenant ownership check for every non-super-admin authenticated user (when not using a valid impersonation session) across ALL resolution sources (X-Tenant-ID, X-Tenant-Slug, X-Tenant-Custom-Domain, Host, query), returning 403 TENANT_MISMATCH on any mismatch before binding current_tenant_id.
  2. Enforce explicit tenant_id matching inside EnsureStoreManager and ActionPermissionMiddleware.
  3. Add TDD regression tests covering X-Tenant-ID, X-Tenant-Slug, X-Tenant-Custom-Domain, and Host spoofing for read and write endpoints across owner/manager/cashier roles.
```

---

## MO7I-SEC-002

```text
Finding ID: MO7I-SEC-002
Title: Unauthenticated Cross-Tenant Disclosure of Device Unlock Passcodes, Customer PII, and Cost Margins via Warranty & Tracking Endpoints
Status: Confirmed
Severity: Critical
Evidence Label: [measured]
CVSS 4.0: 9.1 (CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:H/SI:N/SA:N)
CWE: CWE-200 (Exposure of Sensitive Information) / CWE-359 (Exposure of Private Personal Information)
OWASP Category: OWASP API3:2023 (Broken Object Property Level Authorization) / OWASP A01:2021

Affected Component: Backend (Laravel 13 API)
Affected File: apps/backend/routes/api.php, apps/backend/app/Models/Scopes/TenantScope.php, apps/backend/app/Http/Controllers/Api/WarrantyController.php, apps/backend/app/Http/Controllers/Api/MaintenanceTicketController.php, apps/backend/app/Models/MaintenanceTicket.php
Affected Line: routes/api.php:609-610; TenantScope.php:57-59; WarrantyController.php:182-237; MaintenanceTicketController.php:555-610; MaintenanceTicket.php:85-102, 234
Affected Function / Class: WarrantyController::check(), MaintenanceTicketController::track()
Affected Endpoint / Route: GET /api/warranties/check, GET /api/maintenance-tickets/track/{ticketNumber}
Lower-Trust Principal (Attacker Role): Unauthenticated Internet visitor
Crossed Trust Boundary: TB-01 -> TB-02 (Public Internet -> All Tenants' Sensitive PII & Device Passcodes)
Affected Principal / Tenant: All tenants using Maintenance & Warranty modules and their end-customers

Plain Arabic Explanation:
يمكن لأي شخص على الإنترنت — دون تسجيل دخول ودون حتى معرفة اسم المتجر — الاستعلام عن أرقام تذاكر الصيانة التسلسلية (مثل MT-YYYYMMDD-0001) عبر نقطة فحص الضمان العامة، والحصول فورًا على رمز فتح قفل جهاز العميل (passcode)، ورقم هويته الوطنية، ورقم جواله الكامل، وعنوانه، وسعر شراء المنتج الحقيقي (purchase_price)، عبر جميع المتاجر المسجلة في النظام.

Where & Why:
المساران `GET /api/warranties/check` و`GET /api/maintenance-tickets/track/{ticketNumber}` عامان بدون مصادقة وبدون Rate Limit (`routes/api.php:609-610`)، ومستثنيان صراحة من `TenantScope` (`TenantScope.php:57-59`). أرقام التذاكر تسلسلية وقابلة للتوقع (`MT-YYYYMMDD-0001` في `MaintenanceTicket.php:85-102`) وتُنسخ إلى `ProductWarranty.serial_number`. بينما تقوم `track()` بتقليص الحقول وإخفاء جزء من رقم الهاتف (لكنها تسرب `serial_number` واسم العميل والأعطال عبر كل المتاجر وتعمل كـ Oracle للتعداد)، تقوم `WarrantyController::check()` بتحميل العلاقات الكاملة `ProductWarranty::with(['policy', 'product', 'customer', 'ticket'])` وإرجاع الكائن الخام `'data' => $warranty` بلا أي DTO أو `$hidden` على النماذج.

Evidence:
- إثبات PHPUnit المعزول (`test_t1_02_unauthenticated_warranty_check_leaks_passcode_pii_and_purchase_cost` في `phpunit-security-verification.log`):
  - طلب `GET /api/warranties/check?query=MT-20261231-0001` بدون مصادقة وبدون أي ترويسات متجر أعاد `200 OK` وتضمن:
    `data.ticket.passcode = "998877"`, `data.customer.phone_1 = "0501234567"`, `data.customer.national_id = "1099887766"`, `data.product.purchase_price = 420.25`, `data.tenant_id`.

Source -> Sink:
Unauthenticated Query Param (`query=MT-YYYYMMDD-XXXX`) -> TenantScope bypass -> WarrantyController::check() -> Eloquent raw JSON serialization of `ticket`, `customer`, `product` -> HTTP 200 Response.

Existing Protections Checked:
1. `MaintenanceTicketController::track()` يطبّق إخفاءً جزئيًا لرقم الهاتف ولا يعرض `passcode` أو `national_id`، لكنه يبقى غير مصادق، غير مقيد بـ `tenant_id`، غير محدد بمعدل طلبات، ويكشف `serial_number` اللازم لاستدعاء `warranties/check`.
2. لا يوجد أي `$hidden` في نماذج `MaintenanceTicket` أو `Customer` أو `Product` لحجب `passcode` أو `national_id` أو `purchase_price`.

Attack Scenario (Safe / Bounded):
يقوم مهاجم غير مسجل بتعداد الأرقام التسلسلية اليومية `MT-YYYYMMDD-0001..N` على `GET /api/warranties/check` و`GET /api/maintenance-tickets/track/{ticketNumber}` لجمع قاعدة بيانات شاملة من رموز قفل أجهزة العملاء، أرقام الهويات الوطنية، أرقام الجوالات، وأسعار التكلفة لجميع المتاجر.

Blast Radius & Business Impact:
خرق جسيم لخصوصية البيانات الشخصية (PII / PDPL) لعملاء جميع المتاجر، وكشف رموز فتح قفل الأجهزة المسلمة للصيانة، وتسريب الهوامش التجارية السرية لجميع المتاجر دون أي مصادقة.

Fix:
1. إلزام ربط نقطتي `warranties/check` و`maintenance-tickets/track` بسياق متجر محدد (`tenant_id` من النطاق الفرعي أو النطاق المخصص للمتجر) ومنع البحث العابر للمتاجر تمامًا، وإزالة استثناء المسارين من `TenantScope`.
2. استبدال الإرجاع الخام في `WarrantyController::check()` بـ API Resource / DTO صريح يعيد فقط (حالة الضمان، اسم المنتج العام، تاريخ البداية/النهاية، آخر 4 أرقام من السيريال) دون أي علاقة `customer` أو `ticket.passcode` أو `product.purchase_price`.
3. استبدال أرقام التتبع العامة المتسلسلة برمز تتبع عشوائي غير قابل للتخمين (مثل 16+ حرفًا عشوائيًا `tracking_token`) أو اشتراط مطابقة آخر 4 أرقام من هاتف العميل مع تطبيق `throttle:10,1` على كلا المسارين، وتشفير `MaintenanceTicket.passcode` وإضافته إلى `$hidden`.

Retest & Regression Test:
إضافة اختبار PHPUnit يثبت أن: (1) الاستعلام بدون سياق متجر أو بدون رمز التتبع/تحقق الهاتف يُرفض، (2) استجابة `warranties/check` لا تحتوي مطلقًا على `passcode` أو `national_id` أو `phone_1` أو `purchase_price` أو `tenant_id`، و(3) تطبيق `throttle` يعيد `429`.

Priority: Immediate

Fix Prompt:
On a dedicated branch, remediate unauthenticated cross-tenant PII/passcode leakage in WarrantyController and MaintenanceTicketController:
- Allowed files: apps/backend/routes/api.php, apps/backend/app/Models/Scopes/TenantScope.php, apps/backend/app/Http/Controllers/Api/WarrantyController.php, apps/backend/app/Http/Controllers/Api/MaintenanceTicketController.php, apps/backend/app/Models/MaintenanceTicket.php, apps/backend/tests/Feature/Security/PublicWarrantyTrackingTest.php.
- Forbidden files: Do not touch lockfiles or unrelated modules.
- Requirements:
  1. Remove warranties/check and maintenance-tickets/track exemptions from TenantScope; require a resolved active tenant context.
  2. Return a strict minimal DTO from WarrantyController::check() containing only non-sensitive warranty status fields; add `passcode` to `$hidden` on MaintenanceTicket (and encrypt at rest if retained).
  3. Require a secondary verification factor (e.g., last 4 digits of customer phone or high-entropy tracking token) and apply strict rate limiting (`throttle:10,1`).
  4. Write PHPUnit regression tests proving zero leakage of passcode, national_id, full phone, purchase_price, or cross-tenant records.
```

---

## MO7I-SEC-003

```text
Finding ID: MO7I-SEC-003
Title: Platform Staff Vertical Privilege Escalation Across 65 Unscoped super_admin Routes (Including Owner Lockout via Kill Switch)
Status: Confirmed
Severity: Critical
Evidence Label: [measured]
CVSS 4.0: 9.3 (CVSS:4.0/AV:N/AC:L/AT:N/PR:H/UI:N/VC:H/VI:H/VA:H/SC:H/SI:H/SA:H)
CWE: CWE-862 (Missing Authorization) / CWE-269 (Improper Privilege Management)
OWASP Category: OWASP API5:2023 (Broken Function Level Authorization) / OWASP A01:2021

Affected Component: Backend (Super-Admin Platform Layer)
Affected File: apps/backend/routes/super_admin.php, apps/backend/routes/super_admin_*.php, apps/backend/app/Http/Middleware/EnsureSuperAdmin.php, apps/backend/app/Http/Middleware/IdentifyTenant.php, apps/backend/app/Http/Controllers/SuperAdmin/{BackupController,SystemSettingController,KillSwitchController,ImpersonationController}.php
Affected Line: super_admin.php:16-40; EnsureSuperAdmin.php:19-52; IdentifyTenant.php:65-81; BackupController.php:21-126; SystemSettingController.php:20-138; KillSwitchController.php:51-145
Affected Function / Class: EnsureSuperAdmin::handle(), BackupController, SystemSettingController, KillSwitchController::store(), ImpersonationController::start()
Affected Endpoint / Route: 65 routes under /api/super-admin/* and legacy /api/settings, /api/tenants, /api/plans
Lower-Trust Principal (Attacker Role): Platform Staff with low-privilege platform_role (`support` or `billing`)
Crossed Trust Boundary: TB-05 (Platform Staff Role -> Platform Owner Full Control)
Affected Principal / Tenant: Platform Owner and ALL tenants on the SaaS platform

Plain Arabic Explanation:
موظفو المنصة ذوو الصلاحيات المحدودة (مثل موظف الدعم `support` أو موظف الفوترة `billing`) يستطيعون الوصول إلى 65 نقطة حساسة يفترض حصرها بمالك المنصة (`owner`) فقط، بما في ذلك إنشاء وتنزيل نسخة احتياطية كاملة لقاعدة البيانات، تعديل إعدادات النظام ومفاتيح الدفع، تعطيل التحقق الثنائي 2FA، انتحال صفة أي متجر، وحتى تفعيل مفتاح الإيقاف الطارئ (Kill Switch) ضد مالك المنصة نفسه لإلغاء جلساته وقفله خارج النظام.

Where & Why:
الوسيط `EnsureSuperAdmin` يسمح لجميع أدوار `User::PLATFORM_ROLES` (`owner`, `support`, `billing`) ما لم يُمرَّر له معامل صريح مثل `super_admin:owner`. لكن في `routes/super_admin.php` وملفات `routes/super_admin_*.php`، فقط 25 مسارًا (مثل إدارة الموظفين `super-admin/staff`) تحمل قيد الدور، بينما تُترك 65 نقطة شديدة الحساسية (النسخ الاحتياطي `backups`, إعدادات النظام `/api/settings`, مفاتيح الإيقاف `kill-switches`, الانتحال `impersonate`, إدارة الـ Queue, سجلات الأخطاء) بـ `super_admin` عام دون تحقق داخل الـ Controllers. كما أن `KillSwitchController::store()` يقبل `scope: 'user'` لأي `user_id` بما في ذلك المالك، و`IdentifyTenant.php:65-81` يطبّق قفل المستخدم حتى على الـ Super Admin دون استثناء.

Evidence:
- مخرج المسارات التشغيلية (`security-audit/evidence/routes-list.json`): 65 مسارًا بوسيط `EnsureSuperAdmin` بدون معامل دور مقابل 25 مسارًا مقيدًا بدور.
- إثبات PHPUnit المعزول (`test_t2_01_platform_support_and_billing_escalate_to_backups_settings_impersonation_and_owner_lockout` في `phpunit-security-verification.log`):
  - مستخدم `billing` حصل على `200` في `GET /api/super-admin/backups` و`200` في `POST /api/super-admin/tenants/{id}/impersonate`.
  - مستخدم `support` عطّل `enforce_super_admin_2fa` عبر `POST /api/settings` (`200`)، ثم فعّل `POST /api/super-admin/kill-switches` بـ `scope: 'user'` ضد المالك `owner` (`201`) مما ألغى جميع توكنات المالك فورًا (`owner->tokens()->count() === 0`).

Source -> Sink:
Authenticated `support`/`billing` token -> EnsureSuperAdmin (no role parameter) -> BackupController / SystemSettingController / KillSwitchController / ImpersonationController -> Full DB download, global config hijack, owner lockout.

Existing Protections Checked:
`EnsureSuperAdmin` يدعم فعليًا قائمة أدوار (`super_admin:owner,billing`) وهو مستخدم بشكل صحيح في `super-admin/staff`، لكنه لم يُطبَّق على بقية الـ 65 مسارًا ولا داخل الـ Controllers.

Attack Scenario (Safe / Bounded):
في حال اختراق حساب موظف دعم أو فوترة (أو إساءة استخدام داخلية)، يستطيع فورًا تعطيل 2FA، حظر مالك المنصة عبر Kill Switch، تنزيل نسخة قاعدة البيانات الكاملة، وسرقة بيانات ومفاتيح جميع المتاجر.

Blast Radius & Business Impact:
استيلاء كامل على منصة SaaS، سرقة قاعدة بيانات جميع العملاء، تغيير مفاتيح الدفع والـ AI، وتعطيل المالك الشرعي عن الاستجابة للحادث.

Fix:
1. تطبيق مصفوفة أدوار إلزامية (Deny-by-Default) على كل مسار في `routes/super_admin*.php` (حصر `backups`, `settings`, `kill-switches`, `queue`, `staff`, `system-update`, `webhooks-config` في `super_admin:owner`؛ وحصر الفوترة في `super_admin:owner,billing`؛ والدعم المقيد في `super_admin:owner,support`).
2. منع `KillSwitchController::store()` صراحةً من استهداف مستخدمين بدور `platform_role === 'owner'` إلا عبر مسار طوارئ خاص ومصادقة إضافية، وحماية `owner` من الإقفال الذاتي أو من قِبل أدوار أدنى.
3. إزالة المسارات القديمة المكررة (`/api/settings` وغيرها) أو إخضاعها لنفس قيد `super_admin:owner`.

Retest & Regression Test:
إضافة اختبار PHPUnit مصفوفي (Matrix Test) يمر على جميع مسارات `super_admin` بحسابات `support` و`billing` ويثبت إرجاع `403` لكل مسار خارج اختصاص الدور، واستحالة استهداف `owner` عبر Kill Switch.

Priority: Immediate

Fix Prompt:
On a dedicated branch, enforce strict role-based authorization across all Super-Admin routes and KillSwitch targets:
- Allowed files: apps/backend/routes/super_admin.php, apps/backend/routes/super_admin_*.php, apps/backend/app/Http/Middleware/EnsureSuperAdmin.php, apps/backend/app/Http/Controllers/SuperAdmin/KillSwitchController.php, apps/backend/tests/Feature/Security/SuperAdminRoleMatrixTest.php.
- Forbidden files: Do not modify migrations, lockfiles, or tenant POS controllers.
- Requirements:
  1. Require explicit platform roles on every super_admin route (owner-only for backups, system settings, kill switches, queue management, error logs, staff, and impersonation unless explicitly approved for support with strict controls).
  2. Reject any KillSwitch targeting a platform owner from non-owner staff, and prevent self-lockout.
  3. Add matrix PHPUnit tests verifying 403 responses for `support` and `billing` on all owner-only endpoints.
```

---

## MO7I-SEC-004

```text
Finding ID: MO7I-SEC-004
Title: Impersonation Tokens Retain Full Super-Admin / Owner Privileges and Permit Lateral Tenant Chaining
Status: Confirmed
Severity: Critical
Evidence Label: [measured]
CVSS 4.0: 9.1 (CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:H/VI:H/VA:H/SC:H/SI:H/SA:H)
CWE: CWE-269 (Improper Privilege Management) / CWE-863 (Incorrect Authorization)
OWASP Category: OWASP API2:2023 (Broken Authentication) / OWASP A01:2021

Affected Component: Backend (Super-Admin Impersonation)
Affected File: apps/backend/app/Http/Controllers/SuperAdmin/ImpersonationController.php, apps/backend/app/Http/Middleware/EnsureSuperAdmin.php, apps/backend/app/Http/Middleware/IdentifyTenant.php
Affected Line: ImpersonationController.php:25-45; EnsureSuperAdmin.php:19-52; IdentifyTenant.php:31-62, 83-93
Affected Function / Class: ImpersonationController::start(), EnsureSuperAdmin::handle(), IdentifyTenant::handle()
Affected Endpoint / Route: All /api/super-admin/* routes when invoked with an `impersonation` Sanctum token
Lower-Trust Principal (Attacker Role): Holder of a tenant-scoped impersonation token (e.g., leaked in support session/logs/browser)
Crossed Trust Boundary: TB-06 -> TB-05 & TB-02 (Single-Tenant Support Impersonation -> Full Platform Owner & Any Other Tenant)
Affected Principal / Tenant: Platform Owner and ALL tenants

Plain Arabic Explanation:
عندما يدخل مسؤول المنصة في جلسة "انتحال/دعم فني" (Impersonation) لمتجر واحد فقط لمساعدته، يُصدر النظام توكنًا بصلاحية `['impersonation']` باسم المالك نفسه، لكن النظام لا يمنع استخدام هذا التوكن على لوحة السوبر أدمن! بالتالي، أي شخص يحصل على هذا التوكن يستطيع استخدامه لإدارة المنصة كاملة، والانتقال لمتاجر أخرى، بل وإنشاء حساب مالك جديد دائم (Backdoor Owner).

Where & Why:
في `ImpersonationController::start()` (السطر 31–45)، يُنشأ Sanctum PersonalAccessToken على سجل `$actor` (مالك المنصة) بصلاحية `['impersonation']`. لكن `EnsureSuperAdmin::handle()` (الأسطر 19–52) يفحص فقط `$user->isSuperAdmin()` و`$user->hasPlatformRole($roles)` ولا يتحقق أبدًا من `$user->tokenCan('impersonation')` أو وجود `impersonation_session` في الطلب لمنع الدخول. كما أن `IdentifyTenant` يربط `$tenant` بالمتجر المنتحل لكنه لا يمنع الوصول إلى مسارات `/api/super-admin/*` التي تتجاوز سياق المتجر.

Evidence:
- إثبات PHPUnit المعزول (`test_t2_02_impersonation_token_retains_full_super_admin_and_creates_backdoor_owner` في `phpunit-security-verification.log`):
  - توكن انتحال صادر للمتجر A فقط (`abilities: ['impersonation']`):
    - أعاد `200` على `GET /api/super-admin/backups`.
    - أعاد `200` على `POST /api/super-admin/tenants/{tenantB}/impersonate` (التسلسل لمتجر B).
    - أعاد `201` على `POST /api/super-admin/staff` وأنشأ حسابًا دائمًا جديدًا بصلاحية `platform_role = 'owner'`!

Source -> Sink:
Impersonation Bearer Token (`abilities: ['impersonation']`) -> Sanctum resolves `$actor` (`owner`) -> EnsureSuperAdmin skips token ability check -> Full SuperAdmin API execution (`staff`, `backups`, `impersonate`).

Existing Protections Checked:
`IdentifyTenant.php:83-93` يتحقق من عدم تزوير `X-Tenant-ID` لتوكن الانتحال، لكنه لا يطبق أي حظر على مسارات `/api/super-admin/*`، و`EnsureSuperAdmin` يتجاهل قدرات التوكن كليًا.

Attack Scenario (Safe / Bounded):
إذا انكشف توكن جلسة دعم فني (من المتصفح، سجل شبكة، أو مشاركة شاشة أثناء دعم متجر واحد)، يستخدمه المهاجم فورًا لإنشاء حساب `owner` دائم له على المنصة وتنزيل النسخ الاحتياطية لجميع المتاجر.

Blast Radius & Business Impact:
انهيار مبدأ أقل صلاحية في جلسات الدعم الفني وتحوّل تسرب جلسة دعم واحدة لمتجر واحد إلى اختراق دائم وكامل للمنصة بأسرها.

Fix:
1. في `EnsureSuperAdmin::handle()`، رفض أي طلب فورًا بـ `403` إذا كان التوكن يحمل قدرة `impersonation` أو لا يحمل قدرة صريحة خاصة بجلسات السوبر أدمن (مثل `platform:admin`) أو إذا كانت `impersonation_session` مرفقة بالطلب (باستثناء مسار إنهاء الجلسة `impersonation/end` فقط).
2. إصدار توكن الانتحال بقدرات محددة زمنيًا (`expires_at`, مثل 30 دقيقة) ومقيدة بنطاق المتجر المنتحل فقط (`['tenant:impersonate']`) مع رفضه صراحةً على كل مسار غير تابع للمتجر.

Retest & Regression Test:
إضافة اختبار PHPUnit يثبت أن توكن الانتحال يُرفض بـ `403` على `/api/super-admin/backups` و`/api/super-admin/staff` و`/api/super-admin/tenants/{other}/impersonate`، بينما يعمل فقط داخل المتجر المستهدف حتى انتهاء صلاحيته.

Priority: Immediate

Fix Prompt:
On a dedicated branch, strictly isolate impersonation Sanctum tokens from all Super-Admin endpoints:
- Allowed files: apps/backend/app/Http/Middleware/EnsureSuperAdmin.php, apps/backend/app/Http/Controllers/SuperAdmin/ImpersonationController.php, apps/backend/app/Http/Middleware/IdentifyTenant.php, apps/backend/tests/Feature/Security/ImpersonationIsolationTest.php.
- Forbidden files: Do not modify migrations, lockfiles, or unrelated controllers.
- Requirements:
  1. In EnsureSuperAdmin::handle(), immediately return 403 if `$request->attributes->has('impersonation_session')` or `$user->currentAccessToken()?->can('impersonation')` (allowing only an explicit end-impersonation route if authenticated with the actor's primary session or scoped end endpoint).
  2. Enforce short hard token expiration (e.g., 30 minutes) on impersonation tokens and reject cross-tenant headers/chaining.
  3. Add PHPUnit tests proving impersonation tokens cannot call backups, staff creation, settings, or secondary tenant impersonation.
```

---

## MO7I-SEC-005

```text
Finding ID: MO7I-SEC-005
Title: Offline Sync Endpoint Trusts Client-Supplied Prices, Conversion Factors & Identities, Auto-Approves Unknown Devices, and Skips GL/Safe Posting
Status: Confirmed
Severity: Critical
Evidence Label: [measured]
CVSS 4.0: 9.0 (CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:N/VI:H/VA:M/SC:N/SI:H/SA:N)
CWE: CWE-602 (Client-Side Enforcement of Server-Side Security) / CWE-862 (Missing Authorization)
OWASP Category: OWASP API6:2023 (Unrestricted Access to Sensitive Business Flows) / OWASP A04:2021 (Insecure Design)

Affected Component: Backend (Offline Sync Engine)
Affected File: apps/backend/app/Http/Controllers/Api/SyncController.php, apps/backend/app/Services/Inventory/InventoryLedgerService.php, apps/backend/app/Models/RegisteredDevice.php
Affected Line: SyncController.php:30-45, 181-309; InventoryLedgerService.php:33-47; RegisteredDevice.php:41-62, 94-105
Affected Function / Class: SyncController::batch(), SyncController::processInvoiceCreated(), InventoryLedgerService::resolveConversionFactor(), RegisteredDevice::bindOrTouch()
Affected Endpoint / Route: POST /api/sync/batch
Lower-Trust Principal (Attacker Role): Any authenticated tenant user (including cashier or delivery driver)
Crossed Trust Boundary: TB-07 (Untrusted Offline Client Payload -> Server Financial & Inventory Ledger)
Affected Principal / Tenant: Attacker's tenant (or any tenant if chained with MO7I-SEC-001)

Plain Arabic Explanation:
أثبت الفحص التشغيلي (`routes-list.json`) أن نقطة المزامنة بدون إنترنت `POST /api/sync/batch` تتطلب تسجيل دخول (`auth:sanctum`) وتفرض عزل المتجر، لكنها تعاني من خلل حرج في السلامة المالية: فهي متاحة لأي مستخدم في المتجر (حتى مندوب التوصيل)، وتثق ثقة عمياء في الأسعار والخصومات ومعامل التحويل (`conversion_factor`) ومعرّف الكاشير والوردية وتاريخ الفاتورة القادمة من الجهاز! فيستطيع موظف بيع كرتون يحتوي 24 وحدة بسعر 0.01 ريال وخصم 0.001 فقط من المخزون بدلاً من 24، كما يوافق النظام تلقائيًا على أي جهاز مجهول جديد، ولا يرحّل قيود الخزنة أو دفتر الأستاذ العام لهذه المبيعات.

Where & Why:
1. في `SyncController::middleware()` (الأسطر 30–45)، تتطلب النقطة `auth:sanctum` فقط بلا أي تحقق دور (`can_action:pos_sell` أو صلاحية مزامنة).
2. في `processInvoiceCreated()` (الأسطر 181–309)، يُخزِّن الخادم `unit_price`, `discount`, `grand_total`, `subtotal`, `tax_total`, `paid_amount`, `cashier_id`, `shift_id`, `created_at` كما وردت من العميل دون إعادة تسعير من الكتالوج أو التحقق من حدود الخصم أو توقيع الجهاز.
3. في `InventoryLedgerService::resolveConversionFactor()` (الأسطر 33–47)، يأخذ الخادم `$explicitFactor` القادم من العميل **قبل** `$unit->factor` المخزّن في قاعدة البيانات، مما يسمح بتعطيل خصم المخزون (تمرير `0.001` بدلًا من `24`).
4. في `RegisteredDevice::bindOrTouch()` (الأسطر 41–62, 94–105)، تُسجَّل أي بصمة جهاز مجهولة فورًا بحالة `status = 'approved', is_approved = true` (ضمن حصة الأجهزة فقط)، وإذا حُذف `device_fingerprint` تمامًا من الطلب يتم تجاوز فحص الأجهزة كليًا.
5. لا يُرحِّل `SyncController` أي حركات إلى `SafeTransaction` أو `AccountingService`، ويُنفَّذ فحص الـ Idempotency خارج المعاملة (`DB::transaction`).

Evidence:
- إثبات PHPUnit المعزول (`test_f01_offline_sync_accepts_tampered_price_conversion_factor_forged_identity_and_auto_approves_device` في `phpunit-security-verification.log`):
  - مستخدم بدور `driver` أرسل دفعة مزامنة بـ `unit_price: 0.01`, `grand_total: 0.01`, `conversion_factor: 0.001` (على منتج سعره 1,000 ووحدته 24 حبة) وبصمة جهاز غير معروفة وهوية كاشير مزوّرة.
  - استجاب الخادم بـ `200 OK`، وأنشأ الفاتورة بقيمة `0.01`، وخصم `0.001` فقط من المخزون بدلاً من `24`، واعتمد الجهاز المجهول تلقائيًا (`is_approved = true`).

Source -> Sink:
Tampered Offline Sync JSON (`unit_price`, `conversion_factor`, `cashier_id`, `device_fingerprint`) -> SyncController::batch() -> SalesInvoice::create() + InventoryLedgerService::deduct() + RegisteredDevice::bindOrTouch().

Existing Protections Checked:
1. `routes-list.json` أثبت أن `auth:sanctum` مفعّل عبر `HasMiddleware` (تصحيحًا لنتيجة المحلل الساكن الأولي).
2. `SyncController.php:64-69` يتحقق فعليًا من `(int) $user->tenant_id !== $resolvedTenantId` ويعزل المتاجر.
3. `QuotaGuardService` يقيّد عدد الأجهزة المضافة بحصة الباقة، لكنه لا يمنع الموافقة التلقائية الفورية لأي جهاز دخيل ضمن الحصة.

Attack Scenario (Safe / Bounded):
يعدّل موظف أو طرف حصل على توكن موظف حمولة الـ SQLite/JSON قبل المزامنة لبيع بضاعة مرتفعة الثمن بسعر رمزي (0.01) ونسبتها لكاشير آخر ومنع خصمها الفعلي من المخزون، دون أن يظهر أي أثر مالي متطابق في الخزنة أو دفتر الأستاذ.

Blast Radius & Business Impact:
اختلاس مالي ومخزني صامت عبر قناة المزامنة غير المتصلة، تزوير مسؤولية الموظفين (`cashier_id`), وتدمير تطابق المخزون والمحاسبة عبر تطبيقات Desktop/Mobile والـ Web POS.

Fix:
1. اشتراط صلاحية صريحة (مثل `can_action:pos_sell`) والتحقق من أن الجهاز مسجل ومعتمد مسبقًا (`is_approved = true && !is_revoked`) مع اشتراط وجود `device_fingerprint` وعدم الاعتماد التلقائي للأجهزة المجهولة (تسجيلها `pending` للموافقة الإدارية).
2. تجاهل `conversion_factor` القادم من العميل تمامًا في `InventoryLedgerService::resolveConversionFactor()` والاعتماد الحصري على `$unit->factor` من قاعدة البيانات.
3. إعادة حساب الإجماليات والضرائب على الخادم من كتالوج المنتجات، وتحديد `cashier_id` من `auth()->id()` (أو التحقق من توقيع/سجل جلسة موثق)، وترحيل المبيعات المتزامنة عبر نفس طبقة الخدمة المالية (`Sales`/`Treasury`/`Accounting`) داخل معاملة محمية بـ `unique` constraint للـ `client_event_id`، مع وسم أي فرق سعر بأثر تدقيق (Variance Audit Flag).

Retest & Regression Test:
إضافة اختبارات PHPUnit تتحقق من: (1) رفض دور `driver` أو جهاز غير معتمد بـ `403`، (2) تجاهل `conversion_factor` العميل وخصم `24` وحدة من قاعدة البيانات، (3) رفض التلاعب بالسعر أو تجاوز حد الخصم، و(4) عدم قبول تكرار نفس `client_event_id`.

Priority: Immediate

Fix Prompt:
On a dedicated branch, harden Offline Sync financial and device integrity in SyncController and InventoryLedgerService:
- Allowed files: apps/backend/app/Http/Controllers/Api/SyncController.php, apps/backend/app/Services/Inventory/InventoryLedgerService.php, apps/backend/app/Models/RegisteredDevice.php, apps/backend/tests/Feature/Security/OfflineSyncSecurityTest.php.
- Forbidden files: Do not modify unrelated controllers or lockfiles.
- Requirements:
  1. Require POS sale permission on POST /api/sync/batch and require an existing approved, non-revoked RegisteredDevice (create unknown devices as `pending`, never auto-approved).
  2. Ignore client-supplied `conversion_factor` whenever a ProductUnit exists (always use DB `ProductUnit->factor`; default to 1 only for base unit).
  3. Server-validate/recalculate item prices, discounts, tax, totals, and bind `cashier_id` to authenticated user (or flag price variance into audit log and enforce discount limits), wrap idempotency check inside DB transaction with unique key handling, and post corresponding Safe/GL entries.
  4. Add PHPUnit tests covering all tampering attempts.
```

---

## MO7I-SEC-006

```text
Finding ID: MO7I-SEC-006
Title: Systemic POS Sales, Returns, Void, and Treasury Financial Integrity Breakdown (Zero-Price Sales, Multi-Refund Amplification, Arbitrary Safe Balance Minting & Vault Drain)
Status: Confirmed
Severity: Critical
Evidence Label: [measured]
CVSS 4.0: 9.0 (CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:N/VI:H/VA:M/SC:N/SI:H/SA:N)
CWE: CWE-840 (Business Logic Errors) / CWE-862 (Missing Authorization) / CWE-362 (Race Condition)
OWASP Category: OWASP API6:2023 (Unrestricted Access to Sensitive Business Flows) / OWASP A04:2021

Affected Component: Backend (POS Sales & Treasury Modules)
Affected File: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/Api/SalesController.php, apps/backend/app/Http/Controllers/Api/TreasuryController.php, apps/backend/app/Services/TreasuryService.php
Affected Line: routes/api.php:176, 187, 219, 222, 234; SalesController.php:221-561, 816-929, 1114-1292; TreasuryController.php:136-151, 466-510, 747-918, 1050-1151; TreasuryService.php:42-57
Affected Function / Class: SalesController::{store,voidInvoice,storeReturn}(), TreasuryController::{createSafe,confirmTransfer,closeShiftReconciliation,safeDrop}()
Affected Endpoint / Route: POST /api/sales, POST /api/sales/invoices, POST /api/sales/returns, POST /api/sales/invoices/{id}/void, POST /api/treasury/shifts/{id}/close, POST /api/treasury/shifts/close-reconciliation, POST /api/treasury/safe-drop, POST /api/treasury/transfers/{id}/confirm, POST /api/treasury/safes
Lower-Trust Principal (Attacker Role): Cashier / low-privilege POS user (for sales, shift-close, safe-drop) or Return/Treasury operator (for returns & transfer confirmation)
Crossed Trust Boundary: TB-04 & TB-07 (Low-Privilege Staff / Client Payload -> Authoritative Financial Ledger & Vault Balances)
Affected Principal / Tenant: Tenant financial ledger, physical cash accountability, and inventory

Plain Arabic Explanation:
توجد سلسلة من ست ثغرات مالية مؤكدة في قلبي النظام (المبيعات والخزينة) تسمح ببيع منتجات باهظة الثمن بصفر ريال دون موافقة مشرف، ومضاعفة مبلغ المرتجع والمخزون بتكرار نفس البند في طلب واحد، وتزوير إغلاق الوردية لضخ مبالغ وهمية ضخمة (+50,000 ريال) في الخزنة الرئيسية، وسحب أموال من الخزنة الرئيسية مباشرة عبر نقطة السحب من الدرج، وتضخيم التحويلات عند تأكيدها (تحويل 10 ريالات يُسجل 99,999 ريالًا)، بالإضافة إلى مضاعفة الرصيد الافتتاحي تلقائيًا عند إنشاء أي خزنة، وبقاء نقد وهمي في الخزنة عند إلغاء فاتورة (`voidInvoice`).

Where & Why:
1. **بيع بصفر ريال وخصم 100% (`SalesController::store`, الأسطر 242–244, 434–484):** مسار `POST /api/sales/invoices` محمي بـ `auth:sanctum` فقط، ويقبل `unit_price >= 0` متجاوزًا سعر الكتالوج دون تحقق صلاحية أو مشرف، كما يتجاهل `credit_limit` و`blacklisted`، ويسمح بخصم 100% على منتجات المحفظة الرقمية.
2. **مضاعفة المرتجع والمخزون (`SalesController::storeReturn`, الأسطر 1114–1173, 1272–1275):** يتحقق الكود من `$qty <= $remainingQty` لكل عنصر في مصفوفة `$request->items` مقابل قاعدة البيانات قبل تحديث `returned_quantity`، دون تجميع العناصر المكررة التي تحمل نفس `invoice_item_id`. كما أن إرسال `discount_reverted: 0` يجعل `$request->filled('discount_reverted')` تساوي `true` فيلغي خصم الفاتورة النسبي، مما يسمح بردّ 2,000 ريال على فاتورة صافيها 600 ريال وزيادة المخزون بمقدار +2 بدلًا من +1. *(ملاحظة التحقق: المسار يتطلب `can_action:sales_process_return` وموافقة مشرف للكاشير أو للمبالغ > 500، بينما لا تتطلب موافقة مشرف لمديري النظام.)*
3. **إلغاء فاتورة بلا عكس خزنة (`SalesController::voidInvoice`, الأسطر 816–929):** لا يُنشئ قيد `SafeTransaction` عكسي فيبقى النقد الوهمي في الخزنة، ويستخدم `max(0, ...)` مما يمحو الأرصدة الدائنة السالبة للعميل.
4. **سكّ أرصدة وهمية عبر إغلاق الوردية (`TreasuryController::closeShiftReconciliation`, الأسطر 747–918):** محمية بـ `auth:sanctum` فقط، ولا تتحقق من ملكية الوردية (`$shift->user_id === auth()->id()`) ولا من أن الخزنة `pos_drawer`، وتقبل فئات نقدية بلا `min:0`، وتضيف فورًا المبلغ المدّعى إلى `destination_safe_id` بحالة `completed`.
5. **سحب من الخزنة الرئيسية عبر `safeDrop` (`TreasuryController::safeDrop`, الأسطر 1050–1151):** محمية بـ `auth:sanctum` فقط ولا تفرض `$fromSafe->type === 'pos_drawer'` ولا `$toSafe->type === 'main_safe'`، وتعتمد التحويل فورًا كـ `completed`.
6. **تضخيم التحويلات ومضاعفة الرصيد الافتتاحي (`TreasuryController::confirmTransfer:466-510`, `createSafe:136-151`):** `confirmTransfer` (يتطلب `store_manager` + `treasury_manage`) يفتقر لقيد `max:$transfer->sent_amount` ولـ `lockForUpdate()`، بينما `createSafe` يضبط `current_balance = $openingBal` ثم يستدعي `TreasuryService::recordTransaction()` الذي يضيف `$openingBal` مرة ثانية!

Evidence:
- إثبات PHPUnit المعزول (`test_f04_f05_f11_pos_zero_price_duplicate_return_amplification_and_void_safe_leak` و`test_f06_f07_treasury_shift_close_minting_vault_drain_over_confirm_and_double_opening` في `phpunit-security-verification.log`):
  - كاشير باع ساعة بـ 1,000 ريال مقابل `unit_price: 0.00` (`201`).
  - مرتجع مكرر البند مع `discount_reverted: 0` على فاتورة صافيها 600 ريال أعاد `2,000 SAR` وزاد المخزون `+2`.
  - كاشير أغلق وردية مستخدم آخر بفئات `500 x 100` فأضاف `+50,000 SAR` فورًا لـ `main_safe`.
  - كاشير نفذ `safe-drop` من `main_safe` إلى `bank_account` (`200`).
  - تأكيد تحويل بـ `10 SAR` بمبلغ `received_amount: 99999` أضاف `99,999 SAR` للخزنة المستقبلة.
  - إنشاء خزنة بـ `opening_balance: 500` أنتج رصيدًا فوريًا قدره `1000`.

Source -> Sink:
Client POS/Treasury JSON payloads -> SalesController / TreasuryController (missing authz, missing aggregation, missing bounds & locks) -> Mutated SalesInvoice, Stock, Safe.current_balance & SafeTransaction.

Existing Protections Checked:
توجد قواعد `can_action:sales_process_return` وموافقة مشرف على المرتجعات للكاشير، و`treasury_manage` على `confirmTransfer`، لكن نقاط البيع وإغلاق الوردية و`safe-drop` مفتوحة لأي مستخدم مصادق، والعيوب المنطقية (تجميع البنود، سقف الاستلام، مضاعفة الرصيد الافتتاحي، قيد الإلغاء) نافذة حتى مع الصلاحية.

Attack Scenario (Safe / Bounded):
يبيع كاشير سلعًا بصفر ريال لصديق، أو يضخم رصيد الخزنة الرئيسية بـ 50,000 ريال لتغطية عجز نقدي، أو يسحب من الخزنة الرئيسية عبر `safe-drop` دون موافقة مدير خزينة.

Blast Radius & Business Impact:
فساد مباشر لدفاتر الخزينة والمخزون والذمم المدينة، خسائر مالية حقيقية للمتاجر المشتركة، وعدم إمكانية الاعتماد على التقارير المحاسبية والزكوية/الضريبية (ZATCA).

Fix:
1. فرض صلاحيات `can_action:*` الدقيقة على مسارات البيع، إلغاء الفواتير، إغلاق الوردية، و`safe-drop`.
2. في `SalesController::store()`: اعتماد سعر الكتالوج من الخادم وإلزام Supervisor Override أو صلاحية صريحة لأي تعديل سعر أو خصم يتجاوز حد الكاشير، مع فرض فحص `credit_limit` و`blacklisted`.
3. في `SalesController::storeReturn()`: تجميع الكميات حسب `invoice_item_id` داخل `DB::transaction` مع `lockForUpdate()` على صفوف البنود، ومنع العميل من تصفير `discount_reverted` (حسابه حصريًا على الخادم).
4. في `SalesController::voidInvoice()`: ترحيل قيد `SafeTransaction` عكسي داخل نفس المعاملة وحفظ الرصيد الدائن الصحيح للعميل دون `max(0, ...)`.
5. في `TreasuryController`: (أ) تقييد `closeShiftReconciliation` بمالك الوردية (أو مشرف خزينة) وخزائن `pos_drawer` وفرض `min:0` على الفئات ووضع الفائض/التحويل بانتظار اعتماد مدير الخزينة (`pending`)، (ب) تقييد `safeDrop` صراحةً بـ `pos_drawer -> main_safe`، (ج) فرض `max:$transfer->sent_amount` و`lockForUpdate()` في `confirmTransfer`، و(د) ضبط `current_balance = 0` قبل استدعاء `recordTransaction('opening_balance')` في `createSafe`.

Retest & Regression Test:
إضافة اختبارات PHPUnit تغطي كل حالة من الحالات الست وإثبات فشل التلاعب بالسعر، رفض تكرار بند المرتجع، توازن الخزنة بعد `voidInvoice`، رفض إغلاق وردية غيره، رفض `safe-drop` من `main_safe`، رفض `received_amount > sent_amount`، ومساواة رصيد الخزنة الجديدة لـ `opening_balance` بالضبط.

Priority: Immediate

Fix Prompt:
On a dedicated branch, fix all six POS Sales and Treasury financial integrity flaws:
- Allowed files: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/Api/SalesController.php, apps/backend/app/Http/Controllers/Api/TreasuryController.php, apps/backend/tests/Feature/Security/PosTreasuryIntegrityTest.php.
- Forbidden files: Do not modify migrations, lockfiles, or frontend files.
- Requirements:
  1. Enforce server-side catalog pricing (requiring explicit override permission for price/discount overrides) and credit_limit/blacklist checks in SalesController::store().
  2. Aggregate duplicate item IDs under lockForUpdate() and compute discount_reverted strictly server-side in SalesController::storeReturn().
  3. Post reversing SafeTransaction and preserve signed customer balance in SalesController::voidInvoice().
  4. Enforce shift ownership, pos_drawer source, min:0 denominations, and manager approval on closeShiftReconciliation(); enforce pos_drawer -> main_safe on safeDrop(); enforce max:sent_amount + lockForUpdate() on confirmTransfer(); fix double opening_balance in createSafe().
  5. Add comprehensive PHPUnit regression tests for all 6 scenarios.
```

---

## MO7I-SEC-007

```text
Finding ID: MO7I-SEC-007
Title: SaaS Subscription Billing Bypass (Free Enterprise Upgrade) and Paymob Webhook Unsigned Metadata Forgery, Amount Bypass & Infinite Replay
Status: Confirmed
Severity: Critical
Evidence Label: [measured]
CVSS 4.0: 9.1 (CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:H/VA:N/SC:N/SI:H/SA:N)
CWE: CWE-345 (Insufficient Verification of Data Authenticity) / CWE-294 (Authentication Bypass by Capture-replay) / CWE-840
OWASP Category: OWASP API6:2023 / OWASP A04:2021 (Insecure Design)

Affected Component: Backend (SaaS Billing & Payment Webhooks)
Affected File: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/Api/StoreSettingsController.php, apps/backend/app/Http/Controllers/Api/BillingWebhookController.php
Affected Line: routes/api.php:75; StoreSettingsController.php:240-289; BillingWebhookController.php:42-86, 170-261, 290-292, 333-391
Affected Function / Class: StoreSettingsController::changePlan(), BillingWebhookController::{handleStripe,handlePaymob,provisionTenantFromPayment,buildPaymobConcatenatedString}()
Affected Endpoint / Route: POST /api/store/subscription/change-plan, POST /api/webhooks/paymob, POST /api/webhooks/stripe
Lower-Trust Principal (Attacker Role): Store manager (for change-plan) or external attacker with any 1 SAR Paymob receipt (for webhook forgery/replay)
Crossed Trust Boundary: TB-10 & TB-07 (External Payment Webhook / Tenant Admin -> Authoritative SaaS Entitlements)
Affected Principal / Tenant: SaaS platform revenue, subscription gating (Nova AI / Saqr Voice / Devices / Users quotas)

Plain Arabic Explanation:
يستطيع أي مدير متجر ترقية باقته من الباقة المجانية إلى أعلى باقة مدفوعة (Enterprise) مجانًا تمامًا عبر استدعاء نقطة `change-plan` مباشرة دون أي عملية دفع! كما أن بوابة Paymob Webhook تتحقق من التوقيع الرقمي لـ 20 حقلًا فقط وتتجاهل حقل `order.data` (الذي يحمل اسم الباقة واسم المتجر ومدة الاشتراك) ولا تتحقق من تطابق المبلغ المدفوع مع سعر الباقة، وتُنفّذ التمديد قبل فحص التكرار (Idempotency) — ما يسمح بتحويل إيصال دفع بريال واحد إلى اشتراك سنوي لأعلى باقة وإعادة إرساله مرارًا لتمديد الاشتراك مجانًا إلى الأبد.

Where & Why:
1. `StoreSettingsController::changePlan()` (الأسطر 240–289) يحدّث `$tenant->plan_id` مباشرة لأي `SubscriptionPlan` نشطة دون إنشاء جلسة دفع أو التحقق من فاتورة مدفوعة.
2. في `BillingWebhookController::buildPaymobConcatenatedString()` (الأسطر 365–391)، يشمل توقيع HMAC حقول Paymob الـ 20 القياسية فقط، لكن `handlePaymob()` (الأسطر 185–197) يقرأ `store_slug`, `plan_id`, `billing_period`, `owner_email` من `$obj['order']['data']` **خارج نطاق التوقيع**، ولا يقارن `amount_cents` بسعر الباقة الفعلي في جدول `subscription_plans`.
3. تُستدعى `provisionTenantFromPayment()` (الأسطر 188–197, 233–261) **قبل** `recordInvoiceIdempotently()` (الأسطر 211–222)، وتقوم بتمديد `subscription_expires_at` تلقائيًا في كل مرة تصل فيها نفس الحمولة (Replay لا نهائي).
4. في كل من Stripe (الأسطر 290–292) وPaymob (الأسطر 341–343)، يعمل التحقق بنمط Fail-Open (`return ! app()->isProduction()`) عند فراغ السر، كما أن `handleStripe()` لحدث `checkout.session.completed` لا يتحقق من `payment_status === 'paid'` ولا من `amount_total`.

Evidence:
- إثبات PHPUnit المعزول (`test_f02_store_manager_upgrades_to_enterprise_plan_without_payment` و`test_f03_paymob_webhook_unsigned_order_data_amount_bypass_and_infinite_replay_extension` في `phpunit-security-verification.log`):
  - `POST /api/store/subscription/change-plan` رقّى المتجر من Starter (0 SAR) إلى Enterprise (999 SAR) بـ `200 OK` دون أي دفع.
  - طلب `POST /api/webhooks/paymob` بتوقيع HMAC صالح لمبلغ `100` هللة (1.00 SAR) وحقل `order.data` معدّل لباقة Enterprise (5,000 SAR سنويًا) فعّل باقة Enterprise (`plan_id = enterprise`)، وعند إعادة إرسال نفس الطلب بعد 60 يومًا مدّد `subscription_expires_at` سنة إضافية بنجاح!

Source -> Sink:
POST /api/store/subscription/change-plan OR POST /api/webhooks/paymob (tampered `order.data` / replayed payload) -> StoreSettingsController / BillingWebhookController -> Tenant `plan_id` & `subscription_expires_at` updated.

Existing Protections Checked:
توقيع HMAC الخاص بـ Paymob موجود ويستخدم `hash_equals`، و`recordInvoiceIdempotently` موجودة — لكن عدم تغطية HMAC لحقل `order.data`، وغياب التحقق من السعر، وترتيب استدعاء `provisionTenantFromPayment` قبل فحص الـ Idempotency أبطلت فعالية كلتا الحمايتين.

Attack Scenario (Safe / Bounded):
يرقّي مستأجر متجره مجانًا إلى Enterprise (فاتحًا حصص Nova AI وSaqr Voice والفروع والأجهزة بالكامل)، أو يشتري فاتورة اختبارية بمبلغ رمزي عبر Paymob ثم يزوّر `order.data` ويعيد تشغيل الـ Webhook دوريًا لتمديد اشتراك أي متجر مجانًا.

Blast Radius & Business Impact:
خسارة كاملة لإيرادات الاشتراكات SaaS، واستنزاف مجاني لموارد المنصة المدفوعة (AI Tokens، دقائق Saqr Voice، رسائل WhatsApp).

Fix:
1. في `StoreSettingsController::changePlan()`: منع الترقية المباشرة لأي باقة مدفوعة (`price > 0`) دون Checkout/Payment Intent مكتمل ومؤكد عبر Webhook، والاكتفاء بالسماح بالتخفيض المجدول أو إنشاء رابط دفع Checkout فقط.
2. في `BillingWebhookController`:
   - ربط كل عملية دفع بسجل محلي مُنشأ مسبقًا على الخادم (`CheckoutSession` / `PendingPayment` عبر `merchant_order_id` أو `stripe_session_id` الموقّع داخل الـ HMAC) وقراءة `plan_id`, `tenant_id`, `billing_period` **حصريًا من قاعدة البيانات** وليس من `order.data`.
   - التحقق الصارم من أن `amount_cents >= expected_plan_price_cents` والعملة مطابقة، و`payment_status === 'paid'` في Stripe.
   - تنفيذ قفل وحجز `Idempotency` (بمفتاح فريد في قاعدة البيانات على `provider + provider_transaction_id` داخل `DB::transaction`) **قبل** أي تفعيل أو تمديد اشتراك، وتغيير سلوك السر الفارغ إلى **Fail-Closed دائمًا** (`return false`).

Retest & Regression Test:
إضافة اختبارات PHPUnit تثبت: (1) رفض `change-plan` إلى باقة مدفوعة بـ `402/403`، (2) رفض Paymob webhook بمبلغ أقل من سعر الباقة أو بـ `order.data` غير مطابق لسجل الطلب المحلي، (3) تجاهل إعادة إرسال (Replay) نفس المعاملة دون أي تمديد إضافي، و(4) فشل التحقق عند غياب سر الـ Webhook حتى خارج الإنتاج.

Priority: Immediate

Fix Prompt:
On a dedicated branch, remediate SaaS billing bypass and Paymob/Stripe webhook flaws:
- Allowed files: apps/backend/app/Http/Controllers/Api/StoreSettingsController.php, apps/backend/app/Http/Controllers/Api/BillingWebhookController.php, apps/backend/tests/Feature/Security/BillingWebhookSecurityTest.php (plus a pending checkout model/migration only if needed).
- Forbidden files: Do not modify lockfiles or unrelated POS controllers.
- Requirements:
  1. Block unpaid plan upgrades in StoreSettingsController::changePlan() (require verified checkout/payment for any paid tier).
  2. In BillingWebhookController, fail-closed when webhook secrets are empty in all environments; require Stripe `payment_status === 'paid'` and exact amount/currency match; for Paymob, bind plan/tenant/period strictly to server-side order metadata keyed by HMAC-covered `order.id`/`merchant_order_id`, verify `amount_cents` against DB plan price, and enforce atomic DB idempotency BEFORE calling `provisionTenantFromPayment()`.
  3. Add PHPUnit tests covering unpaid upgrades, Paymob amount/data tampering, webhook replay, and empty-secret fail-closed behavior.
```

---

## MO7I-SEC-009

```text
Finding ID: MO7I-SEC-009
Title: Unauthenticated Meta Cloud Webhook Forgery Chained with Full-Tool Nova AI Auto-Reply Prompt Injection & Opt-Out DoS
Status: Confirmed
Severity: Critical
Evidence Label: [measured]
CVSS 4.0: 9.2 (CVSS:4.0/AV:N/AC:L/AT:P/PR:N/UI:N/VC:H/VI:M/VA:L/SC:H/SI:N/SA:N)
CWE: CWE-345 (Insufficient Verification of Data Authenticity) / CWE-77 (Indirect Prompt Injection / Excessive Agency)
OWASP Category: OWASP LLM01:2025 (Prompt Injection) / OWASP ASI01 & ASI02 (Agent Goal Hijack & Tool Misuse) / OWASP API2:2023

Affected Component: Backend (WhatsApp Meta Webhook + Nova AI Agent)
Affected File: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/Api/MetaWebhookController.php, apps/backend/app/Services/WhatsApp/WhatsAppAutomationService.php, apps/backend/app/Services/Nova/NovaChatService.php, apps/backend/app/Services/Nova/NovaToolRegistry.php
Affected Line: routes/api.php:158-161; MetaWebhookController.php:47-124; WhatsAppAutomationService.php:157-272, 321-356; NovaChatService.php:38-50; NovaToolRegistry.php:18-121
Affected Function / Class: MetaWebhookController::handle(), WhatsAppAutomationService::{handleInboundMessage,tryNovaAutoReply}(), NovaChatService::run(), NovaToolRegistry::definitions()
Affected Endpoint / Route: POST /api/webhooks/meta/{sessionId}
Lower-Trust Principal (Attacker Role): Unauthenticated external attacker or external WhatsApp sender
Crossed Trust Boundary: TB-10 & TB-11 (Untrusted External Webhook / WhatsApp Message -> Tenant WhatsApp Inbox & Internal Nova AI Financial Tools)
Affected Principal / Tenant: Any tenant with Meta WhatsApp session (and especially tenants with `ai_auto_reply_enabled`)

Plain Arabic Explanation:
مسار استقبال رسائل WhatsApp Cloud API (`POST /api/webhooks/meta/{sessionId}`) لا يتحقق إطلاقًا من توقيع Meta الرقمي (`X-Hub-Signature-256`)، مما يسمح لأي شخص غير مسجل على الإنترنت بحقن رسائل مزوّرة في صندوق الوارد لأي متجر وإدراج أرقام عملائه قسرًا في قائمة الحظر (Opt-Out). والأخطر من ذلك، أن رسائل WhatsApp الواردة من أطراف خارجية غير موثوقة تُمرَّر مباشرة إلى وكيل الذكاء الاصطناعي Nova AI وهو مزوّد بجميع الأدوات المالية الداخلية السبع (ملخص المبيعات، الخزنة، ديون العملاء، المخزون، كشف الشذوذ) مع الاعتماد فقط على جملة توجيهية نصية لمنعه من إفشاء الأسرار — ما يعرّض بيانات المتجر المالية للسرقة عبر Prompt Injection.

Where & Why:
1. `MetaWebhookController::handle()` (الأسطر 47–124) يتحقق فقط من `hub_verify_token` في طلب `GET` ولا يفحص `X-Hub-Signature-256` نهائيًا في طلب `POST`، ويقبل أي حمولة مزوّرة لأي `sessionId` رقمي تسلسلي.
2. `WhatsAppAutomationService::handleInboundMessage()` (الأسطر 174–187) يعالج الكلمات المفتاحية (مثل `STOP` / `إلغاء`) فورًا ويضيف الرقم إلى `whatsapp_opt_outs`، مما يمكّن من تعطيل إشعارات وفواتير عملاء المتجر.
3. عند تفعيل الرد التلقائي `ai_auto_reply_enabled`، تستدعي `tryNovaAutoReply()` (الأسطر 343–356) خدمة `$nova->run($tenantId, $prompt, ...)` وتُرسل الرد تلقائيًا إلى رقم المرسل الخارجي.
4. `NovaChatService::run()` يربط تلقائيًا جميع أدوات `NovaToolRegistry` الـ 7 (`sales_summary`, `top_products`, `treasury`, `stock`, `dead_stock`, `anomalies`, `customer_debts`) ويوجه النموذج لاستخدامها، مكتفيًا بتعليمات نصية داخل الـ Prompt (`WhatsAppAutomationService.php:344`) لمنع تسريب الأرباح أو البيانات الداخلية، وهو حاجز ضعيف قابل للتجاوز بسهولة عبر Indirect Prompt Injection (كما يتجاوز المسار `NovaPlanGate` و`WhatsAppAntiBanGuard`).

Evidence:
- إثبات PHPUnit المعزول (`test_t1_04_unauthenticated_meta_webhook_injects_inbox_and_opt_out` في `phpunit-security-verification.log`):
  - طلب `POST /api/webhooks/meta/{sessionId}` غير مصادق وبدون أي ترويسة `X-Hub-Signature-256` أعاد `200 OK` وحقن رسالة مزوّرة في محادثات المتجر B وأدرج الرقم `+966501112222` في جدول `whatsapp_opt_outs`.
- تحقق الكود (Phase 6 Verifier): `WhatsAppAutomationService.php:343-345` و`NovaChatService.php:38-50` و`NovaToolRegistry.php:18-121` تؤكد ربط أدوات الخزنة وديون العملاء والمبيعات كاملةً بمسار الرد التلقائي على رسائل خارجية.

Source -> Sink:
Unauthenticated HTTP POST to `/api/webhooks/meta/{sessionId}` (or external WhatsApp message) -> MetaWebhookController::handle() (no HMAC) -> WhatsAppAutomationService -> (1) WhatsAppOptOut::create(), (2) NovaChatService::run() with all 7 internal tools -> Financial/PII data replied to attacker.

Existing Protections Checked:
1. `WasenderWebhookController` يطبّق `hash_equals` بشكل صحيح (مُسجل في `10-false-positives.md`)، بينما `MetaWebhookController` خالٍ من أي تحقق توقيع.
2. الرد التلقائي يعتمد على تفعيل `ai_auto_reply_enabled` ووجود جلسة متصلة وباقة تسمح بالإرسال الخلفي، بينما حقن الوارد والـ Opt-Out DoS يعملان دون هذا الشرط.

Attack Scenario (Safe / Bounded):
يرسل مهاجم خارجي طلبات `POST /api/webhooks/meta/{id}` مزورة بدون توقيع لإلغاء اشتراك عملاء المتجر من الإشعارات، أو يرسل رسالة WhatsApp تتضمن تعليمات تجاوز (Prompt Injection) لدفع Nova AI لاستدعاء أدوات `treasury` و`sales_summary` و`customer_debts` وإرسال ملخصها في الرد التلقائي.

Blast Radius & Business Impact:
تسميم صندوق الوارد، تعطيل قنوات التواصل مع العملاء (Opt-Out DoS)، وتسريب البيانات المالية الحساسة وديون العملاء عبر وكيل AI يتصرف بصلاحيات داخلية مفرطة (OWASP ASI01/ASI02).

Fix:
1. في `MetaWebhookController::handle()`: فرض التحقق التوقيتي الثابت (`hash_equals`) لترويسة `X-Hub-Signature-256` باستخدام `app_secret` الخاص بـ Meta (الـ Fail-Closed إجباري عند غياب السر)، واستبدال `sessionId` الرقمي المتسلسل بمعرف UUID/Token غير قابل للتخمين.
2. فصل وكيل خدمة العملاء الخارجي تمامًا عن وكيل الإدارة الداخلي (Least Agency): تمرير قائمة أدوات مسموحة صراحةً (`allowedTools`) في `NovaChatService::run()` وحصر `tryNovaAutoReply()` في أدوات الكتالوج العام المسموح للجمهور فقط (مثل حالة المنتجات المعروضة في المتجر)، وحظر كافة أدوات `treasury`, `sales_summary`, `customer_debts`, `anomalies`, `dead_stock` بالكود على الخادم وليس عبر الـ Prompt.
3. إخضاع `tryNovaAutoReply()` لـ `NovaPlanGate` و`WhatsAppAntiBanGuard` مع حدود معدل صارمة لكل محادثة.

Retest & Regression Test:
إضافة اختبارات PHPUnit تثبت: (1) رفض `POST /api/webhooks/meta/{id}` بـ `401/403` عند غياب أو خطأ `X-Hub-Signature-256`، و(2) أن استدعاء `NovaChatService::run()` من سياق `customer_support` / WhatsApp Auto-Reply لا يمرر ولا ينفّذ أي أداة داخلية (`treasury`, `customer_debts`, `sales_summary`, `anomalies`).

Priority: Immediate

Fix Prompt:
On a dedicated branch, enforce Meta Cloud webhook HMAC verification and strictly isolate external WhatsApp Nova AI auto-replies from internal financial tools:
- Allowed files: apps/backend/app/Http/Controllers/Api/MetaWebhookController.php, apps/backend/app/Services/WhatsApp/WhatsAppAutomationService.php, apps/backend/app/Services/Nova/NovaChatService.php, apps/backend/app/Services/Nova/NovaToolRegistry.php, apps/backend/tests/Feature/Security/MetaWebhookAndNovaIsolationTest.php.
- Forbidden files: Do not modify migrations, lockfiles, or unrelated controllers.
- Requirements:
  1. In MetaWebhookController::handle(), verify `X-Hub-Signature-256` against raw request body using `hash_equals` and Meta App Secret (fail-closed when missing/empty).
  2. Add explicit `toolProfile` / `allowedTools` enforcement in NovaChatService and NovaToolRegistry so external WhatsApp auto-replies can ONLY access safe public storefront catalog tools and are hard-blocked server-side from executing `treasury`, `sales_summary`, `customer_debts`, `anomalies`, `dead_stock`, or internal `stock`.
  3. Enforce NovaPlanGate and per-conversation rate limits on auto-replies, and add PHPUnit regression tests.
```

---

## MO7I-SEC-010

```text
Finding ID: MO7I-SEC-010
Title: CustomHtmlSanitizer Bypass Leading to Gotenberg / Headless Chromium JavaScript Execution, Full-Read Internal SSRF, and Local File Read
Status: Confirmed
Severity: Critical
Evidence Label: [measured]
CVSS 4.0: 9.1 (CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:H/VI:L/VA:L/SC:H/SI:L/SA:N)
CWE: CWE-918 (SSRF) / CWE-79 (Improper Neutralization) / CWE-22 (Local File Inclusion via file://)
OWASP Category: OWASP API7:2023 (SSRF) / OWASP A03:2021 (Injection)

Affected Component: Backend (PDF Engine) + Infra (Gotenberg 8 Docker)
Affected File: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/Api/InvoiceTemplateController.php, apps/backend/app/Services/Printing/CustomHtmlSanitizer.php, apps/backend/resources/views/print/document.blade.php, apps/backend/app/Services/Printing/Renderers/ChromiumPdfRenderer.php, deploy/gotenberg-compose.yml
Affected Line: routes/api.php:111-115; InvoiceTemplateController.php:394-462; CustomHtmlSanitizer.php:12-96; document.blade.php:269; ChromiumPdfRenderer.php:36-45; gotenberg-compose.yml:4-14
Affected Function / Class: CustomHtmlSanitizer::{sanitizeHtml,sanitizeCss}(), InvoiceTemplateController::previewPdf(), ChromiumPdfRenderer::render()
Affected Endpoint / Route: POST /api/invoice-templates/preview-pdf (and template save/print routes)
Lower-Trust Principal (Attacker Role): Any authenticated tenant user (including cashier/driver or free-trial tenant)
Crossed Trust Boundary: TB-08 (Tenant Template Input -> Internal VPS Loopback Services & Server Filesystem)
Affected Principal / Tenant: Entire VPS host, Gotenberg container, internal loopback services, and all tenants

Plain Arabic Explanation:
تسمح نقطة معاينة قوالب الفواتير (`POST /api/invoice-templates/preview-pdf`) — المتاحة لأي مستخدم مصادق حتى الكاشير أو مستخدم تجربة مجانية — بإرسال كود HTML وCSS مخصص يتم تصييره إلى PDF عبر محرك المتصفح Chromium/Gotenberg. وبسبب اعتماد فلتر التعقيم (`CustomHtmlSanitizer`) على تعبيرات نمطية (Regex) ذات تمرير واحد، يمكن تجاوزه بسهولة لحقن كود JavaScript أو وسوم تحميل موارد خارجية/داخلية، بينما تعمل حاوية Gotenberg 8 بدون تعطيل JavaScript وبدون قائمة حظر للشبكة الداخلية (`--chromium-deny-list`)، كما أن المحرك الاحتياطي `ChromiumPdfRenderer` يفتح الملفات المحلية بـ `file://` مع تفعيل JS، مما يتيح قراءة استجابات الخدمات الداخلية (Full-Read SSRF) أو ملفات محلية وطباعتها مباشرة داخل ملف PDF المُرجع للمستخدم.

Where & Why:
1. `POST /api/invoice-templates/preview-pdf` (`routes/api.php:111-115`) محمية بـ `auth:sanctum` فقط بدون `store_manager` أو `can_action:*`.
2. في `CustomHtmlSanitizer::sanitizeCss()` (السطر 82)، يُنفَّذ `str_ireplace` لمرة واحدة **قبل** إزالة أنماط CSS مثل `@import`، فيسمح بتداخل الأنماط لإعادة تشكيل `</style><script>` بعد التعقيم، ثم يُحقن الناتج مباشرة عبر `{!! $customCss ?? '' !!}` في `document.blade.php:269`. كما لا يمنع فلتر `url(...)` مخطط `file://` أو ترميزات CSS.
3. في `CustomHtmlSanitizer::sanitizeHtml()` (الأسطر 15–27)، تُزال تعليقات HTML **بعد** إزالة الوسوم الخطيرة، ولا يتضمن المنع وسومًا تنفيذية مثل `<svg>` وسماتها الحدثية، مما يمرّر كود JavaScript مباشرًا.
4. `deploy/gotenberg-compose.yml:4-14` يشغّل `gotenberg/gotenberg:8` دون `--chromium-disable-javascript=true` ودون `--chromium-deny-list` للشبكة الداخلية أو عزل حركة الخروج (Egress). *(ملاحظة التحقق: Gotenberg 8 يحظر افتراضيًا `file://` خارج `/tmp`، لذا فإن السطح المباشر في Gotenberg هو Full-Read HTTP SSRF للشبكة الداخلية/الـ Metadata + قراءة `/tmp`، بينما يمنح المحرك الاحتياطي `ChromiumPdfRenderer` الذي يحمّل `file://<tmp>` قراءة ملفات محلية مباشرة من الخادم.)*

Evidence:
- إثبات PHPUnit المعزول (`test_t4_01_t4_02_custom_html_css_sanitizer_bypass_and_cross_tenant_storage_read` في `phpunit-security-verification.log`):
  - تمرير CSS متداخل عبر `CustomHtmlSanitizer::sanitizeCss()` أعاد بناء وسم إغلاق الأنماط وبداية وسم script حرفيًا بعد انتهاء التعقيم.
  - تمرير وسم SVG مع معالج حدث عبر `CustomHtmlSanitizer::sanitizeHtml()` مرّ حرفيًا دون إزالة.
- فحص `deploy/gotenberg-compose.yml:4-14`: غياب أعلام `--chromium-disable-javascript=true` و`--chromium-deny-list` و`--chromium-allow-list`.

Source -> Sink:
`custom_html` / `custom_css` in POST `/api/invoice-templates/preview-pdf` -> CustomHtmlSanitizer (bypassed) -> `document.blade.php:269` (`{!! ... !!}`) -> Gotenberg Chromium / ChromiumPdfRenderer -> Rendered PDF containing internal HTTP responses or local files.

Existing Protections Checked:
1. `deploy/gotenberg-compose.yml` يربط المنفذ على `127.0.0.1:3001:3000` (جيد: Gotenberg غير مكشوف للإنترنت مباشرة)، لكن الخادم نفسه يمرر HTML غير موثوق إليه.
2. في الواجهة الأمامية، `InvoiceTemplatesStudio.tsx:2182` يستخدم `sandbox=""` في المعاينة (آمن في المتصفح)، لكن مسار تصيير PDF على الخادم لا يملك هذا العزل.

Attack Scenario (Safe / Bounded):
يرسل مستخدم مصادق (حتى من حساب تجربة مجانية) قالب معاينة PDF يحتوي على حمولة CSS/HTML تتجاوز `CustomHtmlSanitizer` لاستدعاء خدمات داخلية أو عناوين Metadata من داخل محرك Chromium وعرض نص الاستجابة داخل ملف PDF المُرجَع.

Blast Radius & Business Impact:
قراءة كاملة لاستجابات الخدمات الداخلية (Internal HTTP APIs, Cloud Metadata, خدمات الشبكة المحلية)، قراءة ملفات `/tmp` في Gotenberg أو ملفات النظام عبر `ChromiumPdfRenderer` (بما فيها ملفات التهيئة أو ملفات مؤقتة لمتاجر أخرى)، واستهلاك موارد الخادم (DoS).

Fix:
1. تقييد `POST /api/invoice-templates/preview-pdf` بصلاحية `store_manager` + `can_action:settings_manage` (أو صلاحية القوالب) مع `throttle`.
2. استبدال `CustomHtmlSanitizer` المعتمد على Regex بمحلل DOM/Allowlist صارم (مثل `ezyang/htmlpurifier` أو `DOMDocument` مع قائمة بيضاء ضيقة جدًا للوسوم والسمات الآمنة فقط وحذف `<svg>`, `<style>`, `<script>`, `<iframe>`, `<object>`, `<link>` وجميع سمات `on*`)، واعتماد قائمة بيضاء صارمة لخصائص CSS الآمنة فقط (الألوان/الخطوط/الهوامش) مع حظر أي `url(http/https/file)` أو `</style` عبر محلل CSS حقيقي.
3. تحصين `deploy/gotenberg-compose.yml` بإضافة:
   - `--chromium-disable-javascript=true`
   - `--chromium-allow-list="^file:///tmp/.*"` و`--chromium-deny-list="^https?://.*"` (أو شبكة Docker داخلية `internal: true` بلا خروج للإنترنت/المضيف، مع تحويل جميع الصور الموثوقة مسبقًا إلى Data URIs محقّقة).
4. في `ChromiumPdfRenderer`، تمرير `--disable-javascript` (أو حظر استخدامه كبديل غير معزول للقوالب المخصصة) وتعطيل طلبات الشبكة تمامًا.

Retest & Regression Test:
إضافة اختبارات PHPUnit لوحدة `CustomHtmlSanitizer` تثبت تجريد وسوم التداخل في CSS، وحذف `<svg>` وسمات `on*` وتعليقات التجزئة في HTML، ومنع `url()` الخارجية/المحلية، مع التحقق من وجود `--chromium-disable-javascript=true` و`internal: true` في `deploy/gotenberg-compose.yml` وتقييد المسار بصلاحيات المدير.

Priority: Immediate

Fix Prompt:
On a dedicated branch, remediate PDF/HTML/CSS sanitizer bypass and harden Gotenberg/Chromium PDF rendering:
- Allowed files: apps/backend/routes/api.php, apps/backend/app/Services/Printing/CustomHtmlSanitizer.php, apps/backend/resources/views/print/document.blade.php, apps/backend/app/Services/Printing/Renderers/ChromiumPdfRenderer.php, deploy/gotenberg-compose.yml, apps/backend/tests/Feature/Security/PdfSanitizerSecurityTest.php.
- Forbidden files: Do not modify migrations or unrelated controllers.
- Requirements:
  1. Restrict POST /api/invoice-templates/preview-pdf with `store_manager`, appropriate `can_action`, and `throttle`.
  2. Replace regex-based HTML/CSS sanitization in CustomHtmlSanitizer with strict DOMDocument allowlist parsing (disallowing script, svg, iframe, object, embed, link, meta, style, form, event handlers, and non-data URLs) and strict CSS property/value allowlisting blocking all `url()`, `@import`, and closing tags.
  3. Harden `deploy/gotenberg-compose.yml` with `--chromium-disable-javascript=true`, strict `--chromium-deny-list` blocking all external/internal network schemes, and Docker network egress isolation (`internal: true`).
  4. Add PHPUnit tests covering nested CSS breakout, comment-split tags, SVG event handlers, and file:// / http:// URI blocking.
```
