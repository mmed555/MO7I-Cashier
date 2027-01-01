# 09 — الملاحظات المعلوماتية وتحسينات الدفاع المتعمق (Informational Findings)

> **إجمالي الملاحظات المعلوماتية:** **4 ملاحظات** (`MO7I-INFO-001`–`MO7I-INFO-004`)  
> **منهجية التصنيف:** تطبيقًا للتوجيه الصريح في هذه المراجعة، **لم يُرفع** غياب PostgreSQL RLS أو تخزين التوكن في `localStorage` كـ Confirmed Vulnerabilities تلقائية بدون سلسلة استغلال ملموسة، بل وُثّقا هنا كتوصيات دفاع متعمق استراتيجية طويلة الأمد.

---

## MO7I-INFO-001

```text
Finding ID: MO7I-INFO-001
Title: Absence of PostgreSQL Row-Level Security (RLS) as a Database-Level Multi-Tenant Defense-in-Depth Layer
Status: Confirmed
Severity: Informational
Evidence Label: [measured]
CVSS 4.0: N/A (Informational — Architectural Hardening)
CWE: CWE-284 (Defense-in-Depth)
OWASP Category: OWASP A01:2021 (Broken Access Control)

Affected Component: Backend / PostgreSQL 18 Schema
Affected File: apps/backend/database/migrations/* (103 migrations)
Affected Line: All migrations (0 `ENABLE ROW LEVEL SECURITY` / `CREATE POLICY` statements)
Affected Function / Class: PostgreSQL multi-tenant tables & DB connection middleware
Affected Endpoint / Route: All tenant-scoped database queries
Lower-Trust Principal (Attacker Role): N/A (Architectural safety net against application-layer bugs)
Crossed Trust Boundary: TB-02 (Application Layer -> Database Layer)
Affected Principal / Tenant: All multi-tenant tables in PostgreSQL 18

Plain Arabic Explanation:
يعتمد عزل بيانات المتاجر حاليًا على طبقة التطبيق فقط (`TenantScope` في Laravel)، ولا توجد سياسات Row-Level Security (RLS) على مستوى قاعدة البيانات PostgreSQL 18 عبر جميع الـ 103 ملفات هجرة. غياب RLS ليس ثغرة مستقلة بحد ذاته، لكن وجوده كان سيمنع أو يقلّص أثر أي خطأ مستقبلي في استعلامات `DB::table()` أو نسيان `BelongsToTenant` أو `withoutGlobalScopes()`.

Where & Why:
التطبيق يستخدم PostgreSQL 18 بالفعل، وتطبيق RLS عبر `SET LOCAL app.current_tenant_id = ...` داخل كل طلب ومعاملة يوفّر شبكة أمان حتمية على مستوى محرك قاعدة البيانات.

Evidence:
فحص جميع الـ 103 migration (`security-audit/evidence/static-models-analysis.json` و`Track 1`): 0 سياسات RLS، 13 Model بـ `tenant_id` دون `BelongsToTenant`، 339 `withoutGlobalScopes()`، 60 `DB::table()`.

Source -> Sink:
N/A (Architectural Defense-in-Depth).

Existing Protections Checked:
العزل مطبّق في `TenantScope` و`BelongsToTenant` على 103 من أصل 132 نموذجًا.

Attack Scenario (Safe / Bounded):
غير قابل للاستغلال منفردًا؛ يعمل كمضاعف أمان يوقف التسرب تلقائيًا عند حدوث خطأ برمجي في طبقة التطبيق.

Blast Radius & Business Impact:
يقلل احتمالية تكرار ثغرات Cross-Tenant في المستقبل بشكل جذري.

Fix:
بعد إغلاق `MO7I-SEC-001` وتوحيد سياق المتجر، البدء التدريجي (المرحلة 4 في خارطة الطريق) بتفعيل PostgreSQL RLS على الجداول الأعلى حساسية (`customers`, `sales_invoices`, `safes`, `safe_transactions`, `maintenance_tickets`, `whatsapp_messages`) باستخدام دور قاعدة بيانات غير `BYPASSRLS` للتطبيق وضبط `SET LOCAL app.current_tenant_id` داخل Middleware/Transaction.

Retest & Regression Test:
اختبار PHPUnit على PostgreSQL يتحقق من أن استعلام `DB::table('customers')->get()` بدون تعيين `app.current_tenant_id` أو بـ tenant آخر لا يعيد أي صفوف من متجر مختلف.

Priority: Low

Fix Prompt:
On a dedicated branch (Phase 4 hardening after MO7I-SEC-001 is closed), introduce PostgreSQL Row-Level Security (RLS) on core multi-tenant tables:
- Allowed files: apps/backend/database/migrations/*_enable_rls_*.php, apps/backend/app/Http/Middleware/IdentifyTenant.php, apps/backend/tests/Feature/Security/PostgresRlsTest.php.
- Forbidden files: Do not modify unrelated frontend/Flutter files or lockfiles.
- Requirements:
  1. Enable RLS and tenant isolation policies on core financial/PII tables using `current_setting('app.current_tenant_id', true)::bigint`.
  2. Set `app.current_tenant_id` per request/transaction via an unprivileged non-BYPASSRLS PostgreSQL application role.
  3. Verify with PostgreSQL integration tests.
```

---

## MO7I-INFO-002

```text
Finding ID: MO7I-INFO-002
Title: Browser Auth Token Stored in localStorage and Non-HttpOnly Cookie (Defense-in-Depth Migration Recommendation)
Status: Confirmed
Severity: Informational
Evidence Label: [measured]
CVSS 4.0: N/A (Informational — No Confirmed XSS Chain Found in apps/web)
CWE: CWE-922 (Insecure Storage of Sensitive Information)
OWASP Category: OWASP A07:2021

Affected Component: Web (`apps/web`)
Affected File: apps/web/src/lib/api.ts
Affected Line: apps/web/src/lib/api.ts:130-150
Affected Function / Class: Auth token persistence (`localStorage` + `document.cookie`)
Affected Endpoint / Route: All Next.js authenticated dashboard sessions
Lower-Trust Principal (Attacker Role): Only exploitable if a future XSS vulnerability is introduced in `apps/web`
Crossed Trust Boundary: TB-12 (Browser JS Context -> Sanctum Bearer Token)
Affected Principal / Tenant: Logged-in web admin / super-admin users

Plain Arabic Explanation:
تخزّن واجهة Next.js توكن Sanctum في `localStorage` وكوكي مقروءة عبر JavaScript (`casher_token` بدون `HttpOnly`). ونظرًا لأن الفحص أثبت خلو `apps/web` حاليًا من ثغرات XSS مؤكدة (`0 dangerouslySetInnerHTML`، وتعقيم `QrCodeDisplay`، وعزل `InvoiceTemplatesStudio` بـ `sandbox=""`)، لم يُصنَّف هذا البند كثغرة مؤكدة قابلة للاستغلال، بل كتوصية تحسين معماري لحماية جلسات لوحة التحكم والسوبر أدمن ضد أي XSS مستقبلي.

Where & Why:
أي سكربت JS يُنفذ في أصل التطبيق (بسبب ثغرة XSS مستقبلية أو حزمة طرف ثالث مخترقة) يمكنه قراءة `localStorage` وسرقة توكن Sanctum غير المنتهي (`MO7I-SEC-016`).

Evidence:
مراجعة `apps/web/src/lib/api.ts:130-150` وتأكيد غياب XSS في `Track 6` (`1.5`).

Source -> Sink:
N/A (No active XSS source found in `apps/web`).

Existing Protections Checked:
React escaping افتراضيًا في جميع الشاشات، 0 استخدام لـ `dangerouslySetInnerHTML`، وعزل معاينة القوالب بـ `iframe sandbox=""`.

Attack Scenario (Safe / Bounded):
غير قابل للاستغلال حاليًا بمفرده؛ يشكل مخاطرة إضافية فقط إذا تزامن مع ثغرة XSS مستقبلية أو ملف SVG غير معزول على نفس الأصل (`MO7I-SEC-021`).

Blast Radius & Business Impact:
يسهل سرقة الجلسات إذا وُجد XSS مستقبلي (خصوصًا جلسات Super-Admin).

Fix:
التخطيط للانتقال في جلسات الويب (وخاصة `/super-admin` و`/admin`) إلى Sanctum Stateful SPA Cookie Auth أو Next.js BFF يضع التوكن داخل كوكي `HttpOnly; Secure; SameSite=Lax` غير مقروءة من JavaScript.

Retest & Regression Test:
التأكد بعد الترحيل من أن `document.cookie` و`localStorage` لا يحتويان على أي Bearer Token صالح.

Priority: Low

Fix Prompt:
On a dedicated architectural branch (Phase 4/5), migrate Next.js admin/super-admin web sessions from `localStorage` tokens to `HttpOnly; Secure; SameSite=Lax` cookies via Sanctum stateful auth or Next.js BFF route handlers:
- Allowed files: apps/web/src/lib/api.ts, apps/web/src/middleware.ts, apps/web/src/app/api/**, apps/backend/config/sanctum.php, apps/backend/config/cors.php.
- Forbidden files: Do not break Flutter mobile/desktop Bearer token flows.
- Requirements:
  1. Keep Bearer tokens for Flutter native clients while using HttpOnly cookies for browser sessions (starting with `/super-admin`).
  2. Enforce CSRF protection for cookie-authenticated state-changing requests.
```

---

## MO7I-INFO-003

```text
Finding ID: MO7I-INFO-003
Title: Widespread $guarded = [] (128/132 Models) and 339 withoutGlobalScopes() Calls Requiring Automated Static Guardrails
Status: Confirmed
Severity: Informational
Evidence Label: [measured]
CVSS 4.0: N/A (Informational — Code Governance)
CWE: CWE-915 (Improperly Controlled Modification of Dynamically-Determined Object Attributes)
OWASP Category: OWASP API3:2023

Affected Component: Backend (`apps/backend/app/Models/`, `app/Http/Controllers/`)
Affected File: 128 Eloquent Models + 339 `withoutGlobalScopes()` call sites (`security-audit/evidence/static-models-analysis.json`)
Affected Line: Repo-wide (`static-models-analysis.json`)
Affected Function / Class: Eloquent Mass Assignment & Global Scope bypasses
Affected Endpoint / Route: Repo-wide
Lower-Trust Principal (Attacker Role): N/A (Governance / Regression Prevention)
Crossed Trust Boundary: TB-02
Affected Principal / Tenant: Future code maintainability and tenant isolation hygiene

Plain Arabic Explanation:
يستخدم 128 نموذجًا من أصل 132 نموذجًا في Laravel تعريف `protected $guarded = [];` كما يوجد 339 استدعاء لـ `withoutGlobalScopes()` عبر الباك إند. ومع أن المراجعة اليدوية لم تجد استدعاءً خامًا لـ `$request->all()` يفتح Mass Assignment مباشرًا حاليًا، فإن استمرار هذا النمط يرفع بشدة خطر تسلل ثغرات Cross-Tenant أو تعديل حقول حساسة في أي PR قادم.

Where & Why:
الاعتماد على `$guarded = []` يزيل شبكة أمان Eloquent الافتراضية ضد تمرير حقول غير متوقعة (`tenant_id`, `is_super_admin`, `platform_role`, `current_balance`)، وكثرة `withoutGlobalScopes()` تصعّب المراجعة الأمنية.

Evidence:
`security-audit/evidence/static-models-analysis.json` (`128` `$guarded = []`, `339` `withoutGlobalScopes`, `13` models with `tenant_id` lacking `BelongsToTenant`).

Source -> Sink:
N/A (No raw `$request->all()` mass assignment found in current commit `90753df`).

Existing Protections Checked:
الـ Controllers الحالية تستخدم `$request->validate()` أو قوائم حقول صريحة.

Attack Scenario (Safe / Bounded):
أي مطوّر يضيف لاحقًا `Model::create($request->all())` أو يستدعي `withoutGlobalScopes()` دون تصفية `tenant_id` سيُدخل ثغرة فورية.

Blast Radius & Business Impact:
خطر تراجع أمني (Security Regression) عالٍ عند تطوير ميزات جديدة.

Fix:
إضافة قاعدة PHPStan/Larastan أو Semgrep مخصصة في CI تمنع `$request->all()` في عمليات الإنشاء/التحديث، وتُلزم بتعريف `$fillable` صريحة (أو حراسة الحقول الحساسة في `$guarded`) للنماذج الحساسة (`User`, `Tenant`, `Safe`, `Role`, `SalesInvoice`)، وتتطلب تعليق مراجعة مبرّر لأي `withoutGlobalScopes()` جديد.

Retest & Regression Test:
تشغيل قاعدة CI الساكنة والتحقق من فشلها على أي استخدام جديد غير مبرر لـ `$request->all()` أو `withoutGlobalScopes()`.

Priority: Low

Fix Prompt:
On a dedicated branch, add explicit `$fillable` / guarded protections on security-critical models and a CI static check blocking unsafe mass-assignment patterns:
- Allowed files: apps/backend/app/Models/{User,Tenant,Role,Safe,SalesInvoice}.php, .github/workflows/ci.yml.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Explicitly protect sensitive attributes (`tenant_id`, `platform_role`, `user_type`, `current_balance`, `plan_id`) from mass assignment on core models.
  2. Add a CI check flagging `$request->all()` in `create`/`update`/`fill` calls.
```

---

## MO7I-INFO-004

```text
Finding ID: MO7I-INFO-004
Title: Laravel 13 Built-In storage.local Routes Enabled (config/filesystems.php:36) and .npmrc Minimum Release Age Semgrep Note
Status: Confirmed
Severity: Informational
Evidence Label: [measured]
CVSS 4.0: N/A (Informational)
CWE: CWE-200 / Supply Chain Hygiene
OWASP Category: OWASP A05:2021

Affected Component: Backend (`config/filesystems.php`, `apps/backend/.npmrc`)
Affected File: apps/backend/config/filesystems.php, apps/backend/.npmrc
Affected Line: config/filesystems.php:36 (`'serve' => true`); apps/backend/.npmrc:1
Affected Function / Class: Laravel 13 local disk `serve` routes (`storage.local`, `storage.local.upload`)
Affected Endpoint / Route: `GET|HEAD /storage/{path}`, `PUT /storage/{path}`
Lower-Trust Principal (Attacker Role): N/A (Signed URLs required by Laravel 13)
Crossed Trust Boundary: TB-09
Affected Principal / Tenant: Backend local storage disk

Plain Arabic Explanation:
كشف مخرج المسارات التشغيلية (`routes-list.json`) عن وجود مساري Laravel 13 الافتراضيين `GET /storage/{path}` و`PUT /storage/{path}` بسبب تفعيل `'serve' => true` لقرص `local` في `config/filesystems.php:36`؛ وكلاهما محمي افتراضيًا بتوقيع Laravel الموقع (`ValidateSignature` المعتمد على `APP_KEY`)، لكن إذا لم يكن التطبيق يستخدم روابط `temporaryUrl` على قرص `local` فيُفضل تعطيل `'serve' => false` لتقليص سطح الهجوم والتحقق من أولوية مسار `/storage/*` في Nginx (`MO7I-NV-001`). كما سجّل `semgrep` ملاحظة تحسين واحدة في `apps/backend/.npmrc` لإضافة `min-release-age` ضد هجمات حزم npm حديثة النشر.

Where & Why:
إعدادات افتراضية في Laravel 13 و`.npmrc`.

Evidence:
`security-audit/evidence/routes-list.json` (`storage.local`, `storage.local.upload`) و`security-audit/evidence/semgrep.json` (`npm-missing-minimum-release-age`).

Source -> Sink:
N/A (Signed URLs required; no unauthenticated bypass).

Existing Protections Checked:
مسارات `storage.local` محمية بـ `signed` middleware من Laravel 13.

Attack Scenario (Safe / Bounded):
إذا تسرّب `APP_KEY` أو تعارضت قواعد Nginx مع `/storage/*` فقد يتسع سطح التعرض لقرص `local` (حيث توجد النسخ الاحتياطية/الملفات الخاصة).

Blast Radius & Business Impact:
سطح هجوم زائد غير مستخدم في حال عدم الحاجة لخدمة قرص `local` عبر HTTP.

Fix:
التحقق إن كان التطبيق يحتاج `'serve' => true` على قرص `local`؛ وإن لم يحتجها ضبطها إلى `'serve' => false` في `config/filesystems.php:36`، وفحص تفاعل Nginx مع `/storage/*` في `MO7I-NV-001`.

Retest & Regression Test:
تشغيل `php artisan route:list` والتأكد من اختفاء `storage.local` إذا تم تعطيل `'serve'`.

Priority: Low

Fix Prompt:
On a dedicated branch, disable unused Laravel 13 local disk HTTP serving if no signed local temporary URLs are required:
- Allowed files: apps/backend/config/filesystems.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Audit usages of `Storage::disk('local')->temporaryUrl()` / `temporaryUploadUrl()`; if unused, set `'serve' => false` on the `local` disk in `config/filesystems.php:36`.
```
