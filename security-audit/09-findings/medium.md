# 09 — الثغرات متوسطة الخطورة المؤكدة (Confirmed Medium Findings)

> **إجمالي الثغرات متوسطة الخطورة المؤكدة:** **11 ثغرة** (`MO7I-SEC-015`, `MO7I-SEC-019`–`MO7I-SEC-028`)  
> **ملاحظة المراجعة المستقلة (Phase 6):** أُدرجت `MO7I-SEC-015` هنا بعد خفضها من `High` إلى `Medium` منفردًا لأنها عامل تضخيم ما بعد الاختراق (Blast-Radius Multiplier) وتتطلب ثغرة RCE منفصلة لاستغلالها.

---

## MO7I-SEC-015

```text
Finding ID: MO7I-SEC-015
Title: Next.js Web Application (mo7i-cashier-web) and VPS Deployment Pipeline Run as root Co-Located with releases.muqtaren.com
Status: Confirmed
Severity: Medium (Downgraded from High standalone per Phase 6; high post-exploitation blast-radius multiplier)
Evidence Label: [measured]
CVSS 4.0: 6.3 (CVSS:4.0/AV:N/AC:H/AT:P/PR:N/UI:N/VC:H/VI:H/VA:H/SC:H/SI:H/SA:H)
CWE: CWE-250 (Execution with Unnecessary Privileges)
OWASP Category: OWASP A05:2021 (Security Misconfiguration)

Affected Component: Infra (VPS PM2 & Deployment Scripts)
Affected File: deploy/ecosystem.config.cjs, deploy/deploy.sh, deploy/README.md
Affected Line: deploy/ecosystem.config.cjs:9-32; deploy/deploy.sh:21-90; deploy/README.md:51
Affected Function / Class: PM2 app config `mo7i-cashier-web`, `deploy.sh` deployment workflow
Affected Endpoint / Route: Next.js server process (`127.0.0.1:3000`) and VPS deployment host
Lower-Trust Principal (Attacker Role): Attacker who first obtains RCE in Next.js or compromises CI SSH deploy session
Crossed Trust Boundary: TB-12 (Web Application Process -> Full VPS root OS & Desktop Update CDN Origin)
Affected Principal / Tenant: Entire VPS host, PostgreSQL/Redis, all tenants, and Flutter desktop update distribution (`releases.muqtaren.com`)

Plain Arabic Explanation:
يعمل خادم الواجهة الأمامية Next.js (`mo7i-cashier-web`) تحت PM2 بصلاحية `root` مباشرة (على عكس عملية الـ Queue التي تخفض الصلاحيات إلى `www` عبر `runuser`)، كما يُنفَّذ سكربت النشر `deploy.sh` بصلاحية `root` على نفس الخادم الذي يستضيف أيضًا ملفات تحديثات تطبيقات سطح المكتب (`releases.muqtaren.com`). ورغم أن هذا الإعداد لا يُستغل بمفرده دون ثغرة تنفيذ أوامر منفصلة، فإنه يحوّل أي اختراق مستقبلي للواجهة الأمامية إلى سيطرة كاملة على الخادم وسلسلة توزيع التحديثات.

Where & Why:
في `deploy/ecosystem.config.cjs:9-26`، تُشغِّل `mo7i-cashier-queue` العملية عبر `runuser -u www -- ...`، بينما تُشغَّل `mo7i-cashier-web` مباشرة دون إسقاط الصلاحيات، وحيث إن `deploy/deploy.sh:55-104` يُنفَّذ كـ `root` عبر SSH، يعمل Next.js كـ `root`.

Evidence:
- `deploy/ecosystem.config.cjs:9-32`: غياب `uid`/`user`/`runuser -u www` في تعريف `mo7i-cashier-web`.
- `deploy/deploy.sh:55, 90, 93-104` و`deploy/README.md:51`: تنفيذ النشر وPM2 بصلاحية `root` وتعايش `releases.muqtaren.com` على نفس الـ VPS.

Source -> Sink:
Root SSH deploy -> `deploy.sh` -> PM2 starts `mo7i-cashier-web` as UID 0 (`root`).

Existing Protections Checked:
العملية `mo7i-cashier-queue` تطبق مبدأ أقل صلاحية فعليًا (`runuser -u www`), وNext.js مربوط خلف Nginx، لكن غياب عزل الصلاحيات عن `mo7i-cashier-web` يترك أكبر سطح عرضة للإنترنت يعمل كـ `root`.

Attack Scenario (Safe / Bounded):
في حال اكتشاف ثغرة تنفيذ أوامر أو استغلال اعتمادية في Next.js مستقبلًا، يحصل المهاجم فورًا على صلاحيات `root` كاملة للوصول إلى `.env` وقاعدة البيانات واستبدال ملفات التحديث في `releases.muqtaren.com`.

Blast Radius & Business Impact:
تضخيم جذري لنطاق الاختراق من عملية واجهة أمامية إلى اختراق شامل للخادم وجميع عملاء Desktop/Mobile.

Fix:
1. تشغيل `mo7i-cashier-web` تحت مستخدم نظام غير مميّز (مثل `www` أو مستخدم مخصص `mo7i-web` بصلاحيات قراءة فقط لـ `apps/web/.next`) عبر systemd أو PM2 تحت المستخدم غير المميّز.
2. إنشاء مستخدم نشر محدود الصلاحيات (`deploy`) مع `sudo` محصور بأوامر محددة فقط لإعادة تشغيل الخدمات، وفصل استضافة `releases.muqtaren.com` إلى تخزين كائنات/CDN معزول (مثل Cloudflare R2/S3).

Retest & Regression Test:
فحص `deploy/ecosystem.config.cjs` و`deploy/deploy.sh` ومخرجات `ps -ef | grep next` على الخادم للتأكد من عدم عمل أي عملية تطبيق أو ويب تحت UID 0 (`root`).

Priority: Medium

Fix Prompt:
On a dedicated branch, remove root execution privileges from Next.js PM2 process and deployment scripts:
- Allowed files: deploy/ecosystem.config.cjs, deploy/deploy.sh, deploy/README.md.
- Forbidden files: Do not modify backend/frontend application logic or lockfiles.
- Requirements:
  1. Run `mo7i-cashier-web` under an unprivileged user (e.g., `www` or dedicated `mo7i-web`) matching `mo7i-cashier-queue`.
  2. Update `deploy.sh` and `deploy/README.md` to support a non-root deploy user and document isolated static hosting for `releases.muqtaren.com`.
```

---

## MO7I-SEC-019

```text
Finding ID: MO7I-SEC-019
Title: Cross-Tenant and Cross-User WebPush Subscription Hijack via Global endpoint_hash Upsert
Status: Confirmed
Severity: Medium
Evidence Label: [measured]
CVSS 4.0: 5.3 (CVSS:4.0/AV:N/AC:H/AT:N/PR:L/UI:N/VC:N/VI:M/VA:L/SC:L/SI:M/SA:N)
CWE: CWE-639 (Authorization Bypass Through User-Controlled Key)
OWASP Category: OWASP API1:2023 (BOLA)

Affected Component: Backend (WebPush Notifications)
Affected File: apps/backend/app/Http/Controllers/Api/NotificationController.php, apps/backend/app/Models/PushSubscription.php
Affected Line: NotificationController.php:484-512; PushSubscription.php:1-45
Affected Function / Class: NotificationController::subscribePush()
Affected Endpoint / Route: POST /api/notifications/push/subscribe
Lower-Trust Principal (Attacker Role): Authenticated user who knows or shares a browser push endpoint URL
Crossed Trust Boundary: TB-02 (Tenant A / User A -> Tenant B / User B PushSubscription row)
Affected Principal / Tenant: Victim user/tenant push notification registration

Plain Arabic Explanation:
نموذج اشتراكات إشعارات المتصفح (`PushSubscription`) يستخدم `updateOrCreate` بمفتاح عالمي (`endpoint_hash`) دون `BelongsToTenant` أو تقييد بـ `tenant_id` و`user_id`؛ ما يسمح لمستخدم من متجر A (في حال معرفة أو مشاركة رابط `endpoint` على جهاز مشترك) بالاستحواذ على سجل اشتراك مستخدم من متجر B أو إعادة توجيهه.

Where & Why:
`PushSubscription` غير مزوّد بـ `BelongsToTenant`، ويقوم `NotificationController::subscribePush()` بعمل `PushSubscription::updateOrCreate(['endpoint_hash' => hash('sha256', $endpoint)], ['tenant_id' => ..., 'user_id' => ...])` مما يكتب فوق سجل متجر ومستخدم آخر إذا تطابق الـ Hash.

Evidence:
- إثبات PHPUnit المعزول (`test_t1_07_push_subscription_global_endpoint_hash_hijacks_cross_tenant_record` في `phpunit-security-verification.log`): مستخدم في متجر A أرسل نفس `endpoint` الخاص بمستخدم في متجر B، فتغيرت ملكية السجل في جدول `push_subscriptions` إلى `tenant_id = A, user_id = userA`.

Source -> Sink:
POST `/api/notifications/push/subscribe` (`endpoint`) -> `PushSubscription::updateOrCreate(['endpoint_hash' => ...])` -> Overwrites existing cross-tenant subscription row.

Existing Protections Checked:
المسار يتطلب `auth:sanctum` لكنه لا يشمل `tenant_id` و`user_id` في شروط الـ Upsert، ويعتمد استغلاله على معرفة رابط `endpoint` الخاص بالضحية (جهاز POS مشترك أو تسريب رابط).

Attack Scenario (Safe / Bounded):
على جهاز POS مشترك أو عند معرفة رابط Push endpoint، يقوم مستخدم آخر بإعادة تسجيل نفس الرابط فينتزع السجل من المستخدم/المتجر الأصلي ويعطل وصول تنبيهاته.

Blast Radius & Business Impact:
تعطيل إشعارات الأمان والتنبيهات أو تداخل ملكية سجلات `push_subscriptions` عبر المتاجر.

Fix:
إضافة `BelongsToTenant` إلى `PushSubscription` وتضمين `tenant_id` و`user_id` في مفتاح الفرادة وشروط `updateOrCreate` (مع إرجاع `409` أو إنشاء سجل منفصل ومحو اشتراكات الجلسة السابقة عند تسجيل الخروج).

Retest & Regression Test:
اختبار PHPUnit يثبت أن تسجيل نفس `endpoint` من متجر A لا يعدّل سجل متجر B.

Priority: Medium

Fix Prompt:
On a dedicated branch, scope PushSubscription records strictly by tenant_id and user_id:
- Allowed files: apps/backend/app/Models/PushSubscription.php, apps/backend/app/Http/Controllers/Api/NotificationController.php, apps/backend/tests/Feature/Security/PushSubscriptionIsolationTest.php.
- Forbidden files: Do not modify unrelated notification channels or lockfiles.
- Requirements:
  1. Scope `PushSubscription` with `BelongsToTenant` and include `tenant_id` + `user_id` in lookup/upsert predicates so one tenant/user can never overwrite another tenant's push record.
  2. Add PHPUnit regression test verifying cross-tenant isolation.
```

---

## MO7I-SEC-020

```text
Finding ID: MO7I-SEC-020
Title: Cross-Tenant / Global Catalog Storefront ThemePackageVersion Ownership Overwrite via SHA-256 updateOrCreate
Status: Confirmed
Severity: Medium
Evidence Label: [measured]
CVSS 4.0: 6.4 (CVSS:4.0/AV:N/AC:H/AT:N/PR:L/UI:N/VC:N/VI:H/VA:L/SC:L/SI:M/SA:N)
CWE: CWE-639 / CWE-284
OWASP Category: OWASP API1:2023 (BOLA)

Affected Component: Backend (Storefront Themes Marketplace)
Affected File: apps/backend/app/Services/StorefrontThemes/StorefrontThemePackageStorage.php
Affected Line: StorefrontThemePackageStorage.php:94-105
Affected Function / Class: StorefrontThemePackageStorage::storePackageVersion()
Affected Endpoint / Route: POST /api/storefront/themes/upload (and marketplace package import)
Lower-Trust Principal (Attacker Role): Tenant Store Manager uploading a theme ZIP matching a known SHA-256 package
Crossed Trust Boundary: TB-02 (Tenant A -> Platform Catalog / Tenant B ThemePackageVersion Metadata)
Affected Principal / Tenant: Theme catalog or another tenant sharing identical archive checksum

Plain Arabic Explanation:
عند تخزين نسخة حزمة ثيم (Theme ZIP)، يستخدم النظام `ThemePackageVersion::updateOrCreate(['checksum_sha256' => $checksum], ...)` دون تضمين معرّف المتجر أو الثيم في شرط البحث! بالتالي، إذا رفع متجر A ملف ثيم يطابق `checksum_sha256` لحزمة مملوكة للكتالوج العام أو لمتجر B، فقد يكتب فوق ملكية/بيانات النسخة الموجودة.

Where & Why:
`StorefrontThemePackageStorage.php:94-105` يبحث بالـ `checksum_sha256` فقط عالميًا ويمرر `theme_id`/`tenant_id` في مصفوفة التحديث.

Evidence:
مراجعة الكود المباشرة (`Track 4`, `StorefrontThemePackageStorage.php:94-105`).

Source -> Sink:
Uploaded Theme ZIP -> SHA-256 digest -> `ThemePackageVersion::updateOrCreate(['checksum_sha256' => ...])` -> Mutates existing row across theme/tenant boundary.

Existing Protections Checked:
الرفع مقيد بـ `store_manager` ويخضع للتحقق من صيغة الحزمة، لكن مفتاح الـ Upsert عالمي غير معزول بالثيم/المتجر.

Attack Scenario (Safe / Bounded):
يرفع مدير متجر حزمة ثيم مطابقة لثيم موجود مسبقًا في الكتالوج العام أو لمتجر آخر مما يعيد ربط سجل `ThemePackageVersion` بثيمه أو يغير حالته.

Blast Radius & Business Impact:
إفساد سجل إصدارات ثيمات المتجر الإلكتروني أو اختطاف مرجع حزمة مملوكة لمتجر آخر/المنصة.

Fix:
تضمين `storefront_theme_id` و`tenant_id` في شرط البحث الخاص بـ `updateOrCreate` (أو استخدام `firstOrCreate` مقيد بنطاق المالك وفصل مسار التخزين بـ `tenant_id`).

Retest & Regression Test:
اختبار PHPUnit يرفع نفس ملف ZIP من متجرين مختلفين ويثبت إنشاء سجلين منفصلين دون تعديل سجل المتجر الأول.

Priority: Medium

Fix Prompt:
On a dedicated branch, scope ThemePackageVersion storage strictly per tenant and theme:
- Allowed files: apps/backend/app/Services/StorefrontThemes/StorefrontThemePackageStorage.php, apps/backend/tests/Feature/Security/ThemePackageIsolationTest.php.
- Forbidden files: Do not modify unrelated modules or lockfiles.
- Requirements:
  1. Include `tenant_id` and `theme_id` in the lookup attributes of `ThemePackageVersion::updateOrCreate` so identical ZIP checksums never overwrite another tenant's or global catalog's package record.
  2. Add PHPUnit test verifying two tenants uploading identical ZIPs remain isolated.
```

---

## MO7I-SEC-021

```text
Finding ID: MO7I-SEC-021
Title: ThemeSvgSanitizer & Theme CSS Validator Bypasses and TCPDF Unsanitized Base64 SVG Temp-File Handling
Status: Confirmed
Severity: Medium
Evidence Label: [measured]
CVSS 4.0: 6.1 (CVSS:4.0/AV:N/AC:L/AT:P/PR:L/UI:R/VC:M/VI:M/VA:N/SC:M/SI:M/SA:N)
CWE: CWE-79 (XSS) / CWE-434 (Unrestricted Upload of Dangerous File)
OWASP Category: OWASP A03:2021 (Injection)

Affected Component: Backend (Storefront Themes & TCPDF Fallback)
Affected File: apps/backend/app/Services/StorefrontThemes/ThemeSvgSanitizer.php, apps/backend/app/Services/StorefrontThemes/StorefrontThemePackageValidator.php, apps/backend/app/Services/Printing/Renderers/TcpdfPdfRenderer.php
Affected Line: ThemeSvgSanitizer.php; StorefrontThemePackageValidator.php; TcpdfPdfRenderer.php (base64 SVG extraction)
Affected Function / Class: ThemeSvgSanitizer::sanitize(), StorefrontThemePackageValidator::validateCss(), TcpdfPdfRenderer::render()
Affected Endpoint / Route: POST /api/storefront/themes/upload, PDF fallback routes
Lower-Trust Principal (Attacker Role): Malicious Tenant Store Manager
Crossed Trust Boundary: TB-09 (Tenant Theme/SVG Upload -> Storefront Visitors' Browsers / Server PDF Temp Files)
Affected Principal / Tenant: Storefront visitors (if `/storage/*.svg` served inline) and TCPDF rendering pipeline

Plain Arabic Explanation:
يعتمد منقّي ملفات SVG ومدقق CSS في سوق الثيمات على فلاتر غير شاملة (قوائم منع جزئية لا تغطي كل عناصر الرسوم المتحركة والروابط مثل `<animate>`/`<set>`/`xlink:href` في بعض السياقات أو ترميزات CSS)، كما يقوم المحرك الاحتياطي `TcpdfPdfRenderer` بفك ترميز صور SVG المضمنة بـ Base64 وكتابتها إلى ملفات مؤقتة دون تعقيم كامل.

Where & Why:
التعقيم القائم على قوائم منع (Denylist) لملفات SVG وCSS يترك دائمًا ثغرات تجاوز؛ وعندما تُخدم ملفات SVG مباشرة من `/storage/*` على نفس النطاق (وهو ما يعتمد على ترويسات Nginx الإنتاجية الموثقة في `MO7I-NV-001`)، يمكن أن تؤدي إلى Stored XSS في متصفح زائر المتجر.

Evidence:
مراجعة الكود العميقة (`Track 4`, `[T4-08]` و`[T4-10]`).

Source -> Sink:
Uploaded Theme SVG/CSS -> Partial denylist sanitizer -> Saved to `public` disk / passed to TCPDF temp file -> Browser SVG execution or TCPDF SVG parsing.

Existing Protections Checked:
الواجهة الأمامية لا تستخدم `dangerouslySetInnerHTML` وتعرض الصور عبر `<img>` (وهو ما يعطل السكربتات داخل `<img>` لكن ليس عند فتح رابط `.svg` مباشرة في المتصفح).

Attack Scenario (Safe / Bounded):
يرفع مدير متجر ملف SVG يتجاوز `ThemeSvgSanitizer` ويشارك رابط `/storage/.../icon.svg` المباشر مع زائر أو مشرف على نفس النطاق لتنفيذ كود داخل المتصفح.

Blast Radius & Business Impact:
Stored XSS محتمل على نطاق المتجر/المنصة (اعتمادًا على ترويسات Nginx) ومخاطر معالجة SVG غير المعقم في TCPDF.

Fix:
1. تحويل `ThemeSvgSanitizer` إلى قائمة بيضاء (Allowlist) صارمة عبر `DOMDocument` (السماح فقط بالوسوم الهندسية الأساسية وحذف جميع الوسوم التنفيذية `<script>`, `<foreignObject>`, `<animate>`, `<set>`, `<use>` وجميع سمات `on*` وروابط `http/https/javascript/data`).
2. رفض أي `data:image/svg+xml` غير معقم في `TcpdfPdfRenderer` أو تحويله/حذفه، وإلزام Nginx بإرسال `Content-Security-Policy: sandbox` و`X-Content-Type-Options: nosniff` (أو `Content-Disposition: attachment`) لملفات `.svg` تحت `/storage/*`.

Retest & Regression Test:
إضافة اختبارات PHPUnit ضد `ThemeSvgSanitizer` تغطي `<animate>`, `<set>`, `<foreignObject>`, وروابط `javascript:`/`xlink:href`.

Priority: Medium

Fix Prompt:
On a dedicated branch, convert ThemeSvgSanitizer to strict DOM allowlist sanitization and sanitize SVG data URIs in TcpdfPdfRenderer:
- Allowed files: apps/backend/app/Services/StorefrontThemes/ThemeSvgSanitizer.php, apps/backend/app/Services/Printing/Renderers/TcpdfPdfRenderer.php, apps/backend/tests/Feature/Security/SvgSanitizerTest.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Enforce strict element/attribute allowlist in ThemeSvgSanitizer stripping scripts, foreignObject, SMIL animation tags, event handlers, and external/javascript URIs.
  2. Reject or sanitize SVG base64 data URIs before writing temporary files in TcpdfPdfRenderer.
  3. Add PHPUnit tests covering SVG bypass vectors.
```

---

## MO7I-SEC-022

```text
Finding ID: MO7I-SEC-022
Title: RemoteUrlSecurityGuard DNS Rebinding (TOCTOU) and Pre-Size-Check Memory Buffering
Status: Confirmed
Severity: Medium
Evidence Label: [measured]
CVSS 4.0: 6.3 (CVSS:4.0/AV:N/AC:H/AT:P/PR:L/UI:N/VC:M/VI:N/VA:M/SC:M/SI:N/SA:N)
CWE: CWE-918 (SSRF) / CWE-367 (TOCTOU Race Condition) / CWE-400
OWASP Category: OWASP API7:2023 (SSRF)

Affected Component: Backend (Remote Image Import Guard)
Affected File: apps/backend/app/Services/Security/RemoteUrlSecurityGuard.php, apps/backend/app/Http/Controllers/Api/MediaController.php
Affected Line: RemoteUrlSecurityGuard.php (DNS validation & HTTP fetch); MediaController.php (importFromUrl)
Affected Function / Class: RemoteUrlSecurityGuard::assertSafeUrl() / HTTP download caller
Affected Endpoint / Route: POST /api/media/import-url (and any caller using RemoteUrlSecurityGuard)
Lower-Trust Principal (Attacker Role): Authenticated user permitted to import remote product images
Crossed Trust Boundary: TB-08 (External URL Import -> Internal VPS Loopback / PHP-FPM RAM)
Affected Principal / Tenant: VPS internal services and server memory stability

Plain Arabic Explanation:
يتحقق `RemoteUrlSecurityGuard` من أن عنوان IP الناتج عن DNS ليس عنوانًا داخليًا قبل تنفيذ طلب HTTP، لكنه يترك مكتبة HTTP تقوم بحل DNS مرة ثانية عند الاتصال الفعلي (ثغرة DNS Rebinding TOCTOU)، كما أن الاستجابة قد تُقرأ في الذاكرة قبل التحقق الصارم من الحد الأقصى للحجم أثناء التدفق.

Where & Why:
الفحص يعتمد على استدعاء `dns_get_record`/`gethostbynamel` أولاً ثم تمرير اسم النطاق الخام إلى عميل HTTP دون تثبيت عنوان IP الذي تم التحقق منه (`CURLOPT_RESOLVE`)، ودون فرض حد حجم أثناء القراءة المتدفقة (streaming progress callback) وإغلاق إعادة التوجيه غير المفحوصة.

Evidence:
مراجعة الكود العميقة (`Track 4`, `[T4-09]`).

Source -> Sink:
Caller URL -> DNS resolution #1 (public IP passes) -> DNS resolution #2 inside cURL (rebinds to 127.0.0.1) -> Internal service hit or large stream buffered in RAM.

Existing Protections Checked:
`RemoteUrlSecurityGuard` يمنع عناوين Loopback وRFC1918 وIPv6 الخاصة بشكل جيد في الاستعلام الأول، لكنه لا يربط الاتصال الفعلي بالـ IP المُتحقَّق منه.

Attack Scenario (Safe / Bounded):
يستخدم مهاجم نطاق DNS بـ TTL=0 يبدّل بين عنوان عام وعنوان `127.0.0.1` لتجاوز الفحص الأول والوصول لخدمة داخلية، أو يقدم استجابة HTTP ضخمة بلا `Content-Length` لاستنزاف الذاكرة.

Blast Radius & Business Impact:
تجاوز محتمل لحماية SSRF في استيراد الصور أو استهلاك ذاكرة PHP-FPM.

Fix:
تثبيت عنوان IP المُتحقَّق منه عبر خيار `CURLOPT_RESOLVE` في Guzzle/cURL مع تعطيل التوجيه التلقائي (`allow_redirects => false` أو التحقق عند كل قفزة) وإضافة حد حجم صارم أثناء التدفق (`CURLOPT_PROGRESSFUNCTION` أو قراءة مقطعية حتى الحد الأقصى فقط).

Retest & Regression Test:
اختبار وحدة يثبت تثبيت `CURLOPT_RESOLVE` على الـ IP المسموح ورفض الاستجابات التي تتجاوز الحد الأقصى للحجم حتى بدون ترويسة `Content-Length`.

Priority: Medium

Fix Prompt:
On a dedicated branch, harden RemoteUrlSecurityGuard against DNS rebinding and unbounded response buffering:
- Allowed files: apps/backend/app/Services/Security/RemoteUrlSecurityGuard.php, apps/backend/app/Http/Controllers/Api/MediaController.php, apps/backend/tests/Unit/Security/RemoteUrlSecurityGuardTest.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Pin the validated IP address via cURL `CURLOPT_RESOLVE`, disable automatic redirects (or re-validate every hop), and enforce streaming max-byte cutoffs before buffering in RAM.
  2. Add unit tests verifying IP pinning, redirect validation, and byte-limit enforcement.
```

---

## MO7I-SEC-023

```text
Finding ID: MO7I-SEC-023
Title: Financial Concurrency (TOCTOU) Race Conditions and Ledger Inconsistencies Across HR Advances, Payroll, Supplier Payments, Purchase Returns & Quotations
Status: Confirmed
Severity: Medium
Evidence Label: [measured]
CVSS 4.0: 6.5 (CVSS:4.0/AV:N/AC:H/AT:N/PR:L/UI:N/VC:N/VI:H/VA:N/SC:N/SI:L/SA:N)
CWE: CWE-362 (Concurrent Execution using Shared Resource with Improper Synchronization)
OWASP Category: OWASP API6:2023

Affected Component: Backend (HR/Payroll, Purchasing/AP, Quotations, Accounting)
Affected File: apps/backend/app/Http/Controllers/Api/{EmployeeAdvanceController,PayrollController,SupplierController,PurchaseReturnController,QuotationController}.php, apps/backend/app/Services/AccountingService.php
Affected Line: Track 3 `[F-17]` audited state-transition & balance-check methods
Affected Function / Class: Advance approval/disbursement, Payroll run payout, Supplier payment, Purchase return, Quotation-to-invoice conversion
Affected Endpoint / Route: HR advance/payroll payout, supplier payment, purchase return, and quotation conversion routes
Lower-Trust Principal (Attacker Role): Authorized ERP/HR/Purchasing operator (or accidental double-click/retry)
Crossed Trust Boundary: TB-07 (Concurrent Requests -> Authoritative Financial Balances & Status Transitions)
Affected Principal / Tenant: Tenant payroll, supplier AP balances, and accounting ledger accuracy

Plain Arabic Explanation:
تعتمد عدة عمليات مالية ثانوية في نظام الـ ERP (صرف السلف، صرف الرواتب، سداد الموردين، مرتجعات المشتريات، وتحويل عروض الأسعار إلى فواتير) على قراءة الحالة/الرصيد ثم التحديث دون أقفال صفوف قاعدة البيانات (`SELECT ... FOR UPDATE` / `lockForUpdate()`) أو تحقق ذري من الحالة داخل المعاملة؛ مما يعرّضها لصرف مزدوج (Double Spend) أو تحويل مكرر عند إرسال طلبين متزامنين.

Where & Why:
عمليات فحص الحالة (`status !== 'paid'` أو `status !== 'converted'`) وفحص الرصيد المتبقي تُنفَّذ قبل الاستحواذ على قفل الصف، مما يسمح لطلبين متزامنين باجتياز الشرط معًا. *(ملاحظة: لم تُختبر حالة التزامن متعدد الاتصالات عمليًا لأن اختبارات PHPUnit المعزولة عملت على SQLite `:memory:` — انظر `MO7I-NV-005`.)*

Evidence:
مراجعة الكود المباشرة (`Track 3`, `[F-17]`).

Source -> Sink:
Parallel HTTP POST requests -> Non-locked status/balance check -> Duplicate Safe/AP/Payroll disbursement or duplicate SalesInvoice created from one Quotation.

Existing Protections Checked:
المسارات محمية بصلاحيات إدارية وبعضها يستخدم `DB::transaction()` لكن دون `lockForUpdate()` على السجل الأب قبل التحقق من الحالة.

Attack Scenario (Safe / Bounded):
إرسال طلبين متزامنين في نفس اللحظة لتحويل عرض سعر أو صرف سلفة/راتب يؤدي إلى تسجيل صرف مزدوج من الخزنة أو إنشاء فاتورتين لنفس العرض.

Blast Radius & Business Impact:
ازدواج الصرف النقدي، أرصدة موردين وموظفين غير دقيقة، وحاجة لتسويات محاسبية يدوية.

Fix:
إضافة `->lockForUpdate()->findOrFail($id)` في بداية `DB::transaction()` لجميع عمليات انتقال الحالة المالية والصرف، واستخدام شروط تحديث ذرية (`where('status', 'pending')->update(['status' => 'paid'])` مع فحص عدد الصفوف المتأثرة) وقيود `unique` في قاعدة البيانات لمنع تكرار التحويل.

Retest & Regression Test:
اختبارات PHPUnit تؤكد استخدام `lockForUpdate()` وتتحقق من فشل المحاولة الثانية بعد تغير الحالة، مع اختبار تزامن متوازٍ على PostgreSQL قبل الإطلاق (`MO7I-NV-005`).

Priority: Medium

Fix Prompt:
On a dedicated branch, add pessimistic locking (`lockForUpdate()`) and atomic status guards to ERP financial state transitions:
- Allowed files: apps/backend/app/Http/Controllers/Api/{EmployeeAdvanceController,PayrollController,SupplierController,PurchaseReturnController,QuotationController}.php, apps/backend/tests/Feature/Security/FinancialIdempotencyTest.php.
- Forbidden files: Do not modify lockfiles or unrelated controllers.
- Requirements:
  1. Wrap state checks and disbursements in `DB::transaction()` with `lockForUpdate()` and atomic status transition assertions so duplicate/concurrent requests cannot double-pay or double-convert.
  2. Add PHPUnit tests verifying replay/second transition is rejected with 409/422.
```

---

## MO7I-SEC-024

```text
Finding ID: MO7I-SEC-024
Title: Next.js Edge Middleware /admin Auth Bypass via Query Parameters (?tenant=/?mode=storefront) and Unprotected /super-admin Routes
Status: Confirmed
Severity: Medium
Evidence Label: [measured]
CVSS 4.0: 5.3 (CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N)
CWE: CWE-285 (Improper Authorization) / CWE-602
OWASP Category: OWASP A01:2021 (Broken Access Control)

Affected Component: Web (Next.js 16 Edge Middleware)
Affected File: apps/web/src/middleware.ts, apps/web/src/lib/api.ts
Affected Line: apps/web/src/middleware.ts:163-167, 218-268; apps/web/src/lib/api.ts:136-138
Affected Function / Class: Next.js `middleware()`
Affected Endpoint / Route: /admin/*, /super-admin/*
Lower-Trust Principal (Attacker Role): Unauthenticated browser visitor or low-privilege user forging client cookies
Crossed Trust Boundary: TB-12 (Next.js Edge Guard -> Admin/Super-Admin App Shell)
Affected Principal / Tenant: Admin/Super-Admin UI bundles and client-side routing defense-in-depth

Plain Arabic Explanation:
يعمل حارس Edge Middleware في Next.js بآلية يمكن تخطيها بإضافة معامل استعلام مثل `?tenant=x` أو `?mode=storefront` للعودة المبكرة قبل فحص حماية `/admin/*`، كما أن مسارات `/super-admin/*` غير مشمولة بحارس الـ Middleware أصلًا، وتعتمد فحوص الدور في الـ Middleware على كوكي `casher_user_role` غير موقّعة يمكن للعميل تعديلها. *(ملاحظة: بيانات API الفعلية محمية بخادم Laravel، لكن تخطي الـ Middleware يكشف بنية واجهات الإدارة ويُضعف الدفاع متعدد الطبقات.)*

Where & Why:
في `apps/web/src/middleware.ts:163-167`، يعيد الكود مبكرًا (`return NextResponse.next()`) عند وجود سياق متجر فرعي/معامل استعلام قبل الوصول إلى حارس `/admin` (الأسطر 218–268)، كما لا يوجد حارس لـ `/super-admin`.

Evidence:
مراجعة الكود المباشرة (`Track 6`, `[T6-04]`, `apps/web/src/middleware.ts:163-167, 218-268`).

Source -> Sink:
GET `/admin/settings?mode=storefront` or `/super-admin/*` -> `middleware.ts` early return -> Serves Admin/Super-Admin page shell without server redirect.

Existing Protections Checked:
الواجهة العميلة (`AdminLayout`/`SuperAdminLayout`) تعيد التوجيه لاحقًا، والباك إند يتحقق من Sanctum على استدعاءات API.

Attack Scenario (Safe / Bounded):
يصل زائر غير مسجل إلى ملفات HTML/JS الخاصة بصفحات `/admin/*` و`/super-admin/*` عبر إضافة `?mode=storefront` أو زيارة `/super-admin` مباشرة، مما يكشف مسارات وأسماء الميزات الداخلية.

Blast Radius & Business Impact:
تآكل طبقة الحماية الأولى في Next.js (Defense-in-Depth) وتسرب بنية واجهات الإدارة والسوبر أدمن.

Fix:
تشغيل حراس `/admin/*` و`/super-admin/*` في `middleware.ts` **قبل** أي منطق عودة مبكرة للمتجر العام، وعدم الاعتماد على كوكي غير موقعة (`casher_user_role`) لاتخاذ قرارات صلاحيات حاسمة (أو التحقق من الجلسة عبر BFF/كوكي موقّع).

Retest & Regression Test:
اختبار Next.js unit test لـ `middleware.ts` يثبت أن طلب `/admin/dashboard?mode=storefront` و`/super-admin` بدون جلسة صالحة يُعاد توجيهه إلى صفحة الدخول (`307`/`302`).

Priority: Medium

Fix Prompt:
On a dedicated branch, fix Edge Middleware route guard ordering and add `/super-admin` protection in `apps/web/src/middleware.ts`:
- Allowed files: apps/web/src/middleware.ts, apps/web/src/__tests__/middleware.test.ts.
- Forbidden files: Do not modify backend files or lockfiles.
- Requirements:
  1. Evaluate `/admin` and `/super-admin` auth guards BEFORE any storefront subdomain or query-param (`?tenant=`, `?mode=storefront`) early return.
  2. Never rely on unsigned client-editable role cookies for authoritative access decisions.
  3. Add unit tests covering `/admin?mode=storefront` and `/super-admin` unauthenticated redirects.
```

---

## MO7I-SEC-025

```text
Finding ID: MO7I-SEC-025
Title: CI/CD Supply Chain Weaknesses (SSH TOFU MITM via ssh-keyscan, Missing Production Environment Gate, and 12 zizmor Alerts)
Status: Confirmed
Severity: Medium
Evidence Label: [measured]
CVSS 4.0: 6.1 (CVSS:4.0/AV:N/AC:H/AT:P/PR:L/UI:N/VC:H/VI:H/VA:M/SC:H/SI:H/SA:M)
CWE: CWE-295 (Improper Certificate/Host Key Validation) / CWE-829 (Inclusion of Functionality from Untrusted Control Sphere)
OWASP Category: OWASP A08:2021 (Software and Data Integrity Failures)

Affected Component: Infra (GitHub Actions CI/CD)
Affected File: .github/workflows/deploy.yml, .github/workflows/ci.yml, .github/workflows/release.yml (all 3 workflow files)
Affected Line: .github/workflows/deploy.yml (ssh-keyscan & missing environment: production); all 3 files (6 unpinned uses, 3 excessive-permissions, 3 artipacked)
Affected Function / Class: GitHub Actions deployment and CI pipelines
Affected Endpoint / Route: CI/CD pipeline -> Production VPS SSH (`root`)
Lower-Trust Principal (Attacker Role): Compromised upstream GitHub Action tag or on-path SSH MITM
Crossed Trust Boundary: TB-12 (CI/CD Runner -> Production VPS)
Affected Principal / Tenant: Production VPS and full SaaS deployment pipeline

Plain Arabic Explanation:
يعتمد خط النشر التلقائي (`.github/workflows/deploy.yml`) على `ssh-keyscan` في كل تشغيل لجلب بصمة خادم الإنتاج (ما يعرض الاتصال لهجوم MITM لغياب بصمة خادم مثبتة مسبقًا)، ويفتقر لبيئة `environment: production` بموافقات حماية، كما أظهر فحص `zizmor` وجود 12 تنبيهًا أمنيًا في ملفات GitHub Actions الثلاثة: 6 استخدامات لإجراءات غير مثبتة بـ Commit SHA (تستخدم وسومًا قابلة للتغيير مثل `@v4`)، و3 حالات غياب `permissions:` المقيدة، و3 حالات `persist-credentials: true` الافتراضية.

Where & Why:
- `ssh-keyscan` يثق تلقائيًا بأي مفتاح مضيف يرد على الشبكة (TOFU).
- استخدام `@v4`/`@v2` بدل Full 40-char Commit SHA يعرض الخط لتسميم سلاسل الإمداد.
- غياب `permissions: contents: read` و`persist-credentials: false` يوسع صلاحيات `GITHUB_TOKEN`.

Evidence:
- مخرج `security-audit/evidence/zizmor.json` (6 High `unpinned-uses`, 3 Medium `excessive-permissions`, 3 Medium `artipacked`).
- مراجعة `.github/workflows/deploy.yml` (`Track 6`, `[T6-05]` و`[T6-10]`).

Source -> Sink:
Mutable Action Tag / Unverified SSH Host Key -> GitHub Actions Runner -> Compromised deploy to production VPS.

Existing Protections Checked:
فحص `actionlint` أظهر 0 أخطاء صياغية ولا يوجد استخدام خطير لـ `pull_request_target` مع سحب كود PR غير موثوق.

Attack Scenario (Safe / Bounded):
اختراق وسم إجراء خارجي في GitHub Actions أو اعتراض اتصال SSH أثناء النشر يمكّن من حقن كود خبيث مباشرة في خادم الإنتاج.

Blast Radius & Business Impact:
اختراق كامل لبيئة الإنتاج وسرقة أسرار النشر.

Fix:
1. تثبيت مفتاح خادم الإنتاج (`SSH_KNOWN_HOSTS`) كمتغير/سر ثابت بدلاً من `ssh-keyscan`.
2. إضافة `environment: production` مع مراجعين معتمدين وتفعيل الحماية على فرع `main`.
3. تثبيت جميع `uses:` على 40-char Commit SHA، وإضافة `permissions: { contents: read }` في أعلى كل workflow، وضبط `persist-credentials: false` في `actions/checkout`.

Retest & Regression Test:
إعادة تشغيل `zizmor .github/workflows/` و`actionlint` والتحقق من انخفاض التنبيهات إلى 0.

Priority: Medium

Fix Prompt:
On a dedicated branch, harden all GitHub Actions workflows to resolve zizmor alerts and SSH TOFU:
- Allowed files: .github/workflows/*.yml.
- Forbidden files: Do not modify application source code or lockfiles.
- Requirements:
  1. Pin every third-party `uses:` action to an immutable 40-character commit SHA.
  2. Add minimal top-level `permissions: contents: read` and set `persist-credentials: false` on `actions/checkout`.
  3. Replace runtime `ssh-keyscan` in `deploy.yml` with a pinned `SSH_KNOWN_HOSTS` secret/config and attach `environment: production`.
  4. Verify zero alerts via `zizmor` and `actionlint`.
```

---

## MO7I-SEC-026

```text
Finding ID: MO7I-SEC-026
Title: Flutter muqtaren_print Unvalidated USB Device Path Enables Arbitrary Existing-File Overwrite and Windows UNC/SMB NTLM Credential Leakage
Status: Confirmed
Severity: Medium
Evidence Label: [measured]
CVSS 4.0: 5.7 (CVSS:4.0/AV:L/AC:L/AT:N/PR:L/UI:R/VC:M/VI:M/VA:L/SC:L/SI:N/SA:N)
CWE: CWE-22 (Path Traversal) / CWE-73 (External Control of File Name or Path)
OWASP Category: OWASP MASVS-CODE / OWASP A01:2021

Affected Component: Flutter Desktop (`packages/muqtaren_print`)
Affected File: packages/muqtaren_print/lib/src/ (USB printer transport)
Affected Line: Track 6 `[T6-06]` verified USB path open/write sink
Affected Function / Class: USB printer direct path writer in `muqtaren_print`
Affected Endpoint / Route: Desktop printer settings / USB print job dispatch
Lower-Trust Principal (Attacker Role): Malicious or compromised store admin configuring a printer path synced/entered on Windows/Linux/macOS cashier workstations
Crossed Trust Boundary: TB-12 (Printer Path Configuration -> Local Workstation Filesystem / Windows SMB Outbound Auth)
Affected Principal / Tenant: Cashier desktop workstations

Plain Arabic Explanation:
تقبل حزمة الطباعة `packages/muqtaren_print` مسار طابعة USB نصيًا وتفتحه للكتابة مباشرة كملف نظام دون التحقق من أنه مسار منفذ طابعة فعلي؛ ما يسمح على أنظمة Windows/Linux بالكتابة فوق أي ملف موجود على جهاز الكاشير (تخريب ملفات) أو تمرير مسار شبكة UNC (`\\attacker-host\share`) على Windows ما يدفع النظام لإرسال تجزئة مصادقة SMB/NTLM إلى خادم خارجي.

Where & Why:
لا يوجد تحقق Regex بقائمة بيضاء لمنافذ USB/الطباعة (`\\.\USB001` على Windows أو `/dev/usb/lp*` على Linux)، ويتم تمرير المسار مباشرة إلى API فتح الملفات. *(ملاحظة: لا يوجد OS Command Injection لأن الكود لا يستدعي `Process.run`.)*

Evidence:
مراجعة الكود المباشرة (`Track 6`, `[T6-06]`).

Source -> Sink:
Printer USB path setting -> Direct File/Handle write without device-path allowlist -> Existing file overwrite or Windows SMB NTLM handshake.

Existing Protections Checked:
لا يوجد `Process.run`، مما يمنع تنفيذ أوامر Shell، لكن غياب قائمة بيضاء لمسار الجهاز يترك خطر الكتابة على ملفات ومسارات UNC.

Attack Scenario (Safe / Bounded):
ضبط مسار طابعة على مسار UNC خارجي أو مسار ملف محلي يؤدي عند الطباعة لتسريب NTLM hash على Windows أو تلف ملف محلي مهم.

Blast Radius & Business Impact:
تلف ملفات محلية على محطات الكاشير أو تسريب بيانات مصادقة Windows NTLM على الشبكة المحلية/الخارجية.

Fix:
فرض Regex قائمة بيضاء صارمة لمسارات طابعات USB: على Windows حصرها في `^\\\\\.\\(USB\d+|ESDPRT\d+|TMUSB\d+|DOT4_\d+)$` أو `^\\\\\?\\usb#...`، وعلى Linux حصرها في `^/dev/usb/lp\d+$`، ورفض أي مسارات نسبية أو UNC.

Retest & Regression Test:
إضافة اختبار Dart unit test يثبت قبول مسارات أجهزة الطباعة النظامية ورفض مسارات الملفات العادية ومسارات `\\host\share`.

Priority: Medium

Fix Prompt:
On a dedicated branch, enforce strict device-path allowlisting in `packages/muqtaren_print`:
- Allowed files: packages/muqtaren_print/lib/**, packages/muqtaren_print/test/**.
- Forbidden files: Do not modify backend files or lockfiles.
- Requirements:
  1. Strictly validate USB printer paths against OS-specific device allowlist regexes (Windows `\\.\USB...` / `\\?\usb#...`, Linux `/dev/usb/lp*`) and reject arbitrary file paths and UNC network shares (`\\host\share`).
  2. Add unit tests verifying allowlist enforcement.
```

---

## MO7I-SEC-027

```text
Finding ID: MO7I-SEC-027
Title: Queue Worker current_tenant_id Container Leakage, Unauthenticated stamps/ Media, and Shared Broadcast Notification IDOR
Status: Confirmed
Severity: Medium
Evidence Label: [measured]
CVSS 4.0: 5.9 (CVSS:4.0/AV:N/AC:H/AT:P/PR:L/UI:N/VC:M/VI:M/VA:N/SC:M/SI:N/SA:N)
CWE: CWE-662 (Improper Synchronization) / CWE-284
OWASP Category: OWASP A01:2021

Affected Component: Backend (Queue Workers, TenantScope, Notifications, Media)
Affected File: apps/backend/app/Models/Scopes/TenantScope.php, apps/backend/app/Jobs/*.php, apps/backend/app/Http/Controllers/Api/NotificationController.php, apps/backend/routes/api.php
Affected Line: TenantScope.php:31; NotificationController.php:71-82, 286-392; MediaController (`stamps/`)
Affected Function / Class: TenantScope::apply(), Queue Jobs lifecycle, NotificationController::{index,markAsRead,destroy}()
Affected Endpoint / Route: Queue Worker process, GET/DELETE /api/notifications/*, GET /api/media/stamps/*
Lower-Trust Principal (Attacker Role): Low-privilege tenant user (broadcast notifications) or external visitor (`stamps/` media)
Crossed Trust Boundary: TB-02 & TB-04 (Tenant Job Context / Broadcast Notifications / Store Stamps)
Affected Principal / Tenant: Multi-tenant job isolation, store manager broadcast alerts, and official store stamps

Plain Arabic Explanation:
يجمع هذا البند ثلاث نقاط ضعف متوسطة في العزل والسياق: (1) في عمال الطوابير طويلة التشغيل (`queue:work`)، إذا ربط أحد الـ Jobs معرّف `current_tenant_id` في الحاوية ولم يُنظّفه داخل كتلة `finally` (أو عبر حدث `JobProcessed`/`JobFailed`) فقد يتسرب سياق متجر إلى المهمة التالية، كما أن `TenantScope.php:31` معطل كليًا في `runningInConsole()` مما يلزم كل Job/Command بعزل يدوي دائم، (2) الإشعارات البثية المشتركة داخل المتجر (`user_id IS NULL`) يمكن قراءتها وحذفها من قِبل أي موظف منخفض الصلاحية (كاشير/سائق) مما يحذف تنبيهات إدارية حرجة عن مدير المتجر، و(3) ملفات الأختام الرسمية للمتاجر تحت مسار `stamps/` متاحة للعرض العام دون مصادقة عبر `/api/media/*`.

Where & Why:
- `TenantScope.php:31` يتخطى تطبيق العزل عندما `app()->runningInConsole()`.
- `NotificationController.php:71-82, 286-392` يسمح لأي مستخدم مصادق بعرض وحذف إشعارات `user_id IS NULL` التابعة للمتجر (مثل تنبيهات الاحتيال أو انخفاض المخزون الإدارية).
- `stamps/` ضمن بادئات الوسائط العامة المكشوفة بدون مصادقة.

Evidence:
مراجعة الكود المباشرة (`Track 1` `[T1-07B]`/`[T1-NV-03]` و`Track 5` `[T5-12]`).

Source -> Sink:
Queue job binds container state without cleanup -> Next job inherits state; Low-priv user calls DELETE `/api/notifications/{id}` -> Deletes store-wide alert (`user_id IS NULL`).

Existing Protections Checked:
الـ Jobs الحالية الأربع تفحص `tenant_id` في معظم استعلاماتها لكن غياب التنظيف المركزي في `Queue::after`/`Queue::failing` يجعل أي Job جديد أو خطأ غير معالج سببًا لتسرب فوري.

Attack Scenario (Safe / Bounded):
يحذف كاشير تنبيه `FraudAlert` بثّي (`user_id IS NULL`) قبل أن يراه مدير المتجر، أو يحمّل زائر صورة ختم المتجر الرسمي لتزوير مستندات.

Blast Radius & Business Impact:
إخفاء تنبيهات الأمان الإدارية داخل المتجر، خطر تسرب سياق المتجر في الطوابير، وإمكانية إساءة استخدام صور أختام المتاجر.

Fix:
1. تسجيل مستمعات `Queue::before`, `Queue::after`, `Queue::failing` في `AppServiceProvider` لتفريغ `app()->forgetInstance('current_tenant_id')` حتميًا قبل وبعد كل Job، وإلزام كل Job/Command بـ `TenantContext::runFor($tenantId, ...)`.
2. في `NotificationController`: منع المستخدمين غير الإداريين من حذف أو قراءة إشعارات `user_id IS NULL` المصنّفة إدارية، واستخدام جدول حالة قراءة لكل مستخدم (`notification_reads`) بدل حذف الإشعار المشترك عالميًا.
3. إزالة `stamps/` من المسارات العامة غير المصادقة في `MediaController` وتقديمها فقط عبر `/api/print/*` أو مسار مصادق معزول بـ `tenant_id`.

Retest & Regression Test:
اختبارات PHPUnit تثبت: (1) تفريغ `current_tenant_id` بعد انتهاء/فشل أي Job، (2) رفض حذف كاشير لإشعار `user_id IS NULL` بـ `403`، و(3) رفض الوصول غير المصادق إلى `stamps/`.

Priority: Medium

Fix Prompt:
On a dedicated branch, enforce queue tenant context cleanup, protect broadcast notifications, and restrict store stamps media:
- Allowed files: apps/backend/app/Providers/AppServiceProvider.php, apps/backend/app/Http/Controllers/Api/NotificationController.php, apps/backend/app/Http/Controllers/Api/MediaController.php, apps/backend/tests/Feature/Security/QueueNotificationStampsTest.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Register `Queue::before`, `Queue::after`, and `Queue::failing` hooks to unconditionally clear `current_tenant_id`.
  2. Prevent non-managers from viewing admin broadcast notifications or deleting shared (`user_id IS NULL`) notifications for all users.
  3. Require authentication and tenant scoping for `stamps/` assets.
  4. Add PHPUnit regression tests.
```

---

## MO7I-SEC-028

```text
Finding ID: MO7I-SEC-028
Title: Nova AI Missing Granular RBAC, Unthrottled Quota TOCTOU Race & Exception Leaks, Plus Default-Off Super-Admin 2FA & Weak Seeded Credentials
Status: Confirmed
Severity: Medium
Evidence Label: [measured]
CVSS 4.0: 5.8 (CVSS:4.0/AV:N/AC:H/AT:N/PR:L/UI:N/VC:M/VI:L/VA:L/SC:N/SI:N/SA:N)
CWE: CWE-862 / CWE-362 / CWE-209 / CWE-798 (Default Seeded Weak Credentials)
OWASP Category: OWASP LLM10:2025 (Unbounded Consumption) / OWASP A07:2021

Affected Component: Backend (Nova AI + Super-Admin 2FA + Seeders)
Affected File: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/Api/NovaAiController.php, apps/backend/app/Services/Nova/NovaPlanGate.php, apps/backend/database/seeders/UserAndRoleSeeder.php
Affected Line: routes/api.php:752-766; NovaAiController.php:111-149, 549, 802; NovaPlanGate.php:38-67; UserAndRoleSeeder.php
Affected Function / Class: NovaAiController, NovaPlanGate, UserAndRoleSeeder
Affected Endpoint / Route: /api/nova/*, /api/nova/voice-command, Super-Admin login 2FA
Lower-Trust Principal (Attacker Role): Authenticated tenant user/manager or attacker testing default credentials if seeder ran in prod
Crossed Trust Boundary: TB-04 & TB-11 (Nova AI Quotas & Error Details / Super-Admin Auth)
Affected Principal / Tenant: Tenant AI token budget, internal error telemetry, and Super-Admin login security

Plain Arabic Explanation:
توجد أربع فجوات متوسطة مرتبطة بالذكاء الاصطناعي وتقوية الدخول: (1) مسارات Nova AI (مثل `/api/nova/voice-command`) تفتقر لصلاحيات `can_action:*` الدقيقة وتسمح بطلبات متوازية تتجاوز حصة الرسائل/التوكنز بسبب غياب قفل ذري في `NovaPlanGate` وغياب `throttle`، كما تعيد رسائل استثناءات خام (`$e->getMessage()`) في بعض الاستجابات، و(2) إعداد التحقق الثنائي للسوبر أدمن (`enforce_super_admin_2fa`) معطّل افتراضيًا، مع وجود كلمات مرور افتراضية ضعيفة في `UserAndRoleSeeder` (`admin@casher.app`/`admin123456` وغيرها) يجب ضمان عدم تشغيلها في الإنتاج (تُتحقق بيئيًا في `MO7I-NV-002`).

Where & Why:
- `NovaPlanGate.php:38-67` يقرأ الاستخدام ثم يسمح بالاستدعاء دون قفل أو حجز ذري، و`NovaAiController.php:549, 802` يمرّر `$e->getMessage()` للعميل.
- `enforce_super_admin_2fa` يبدأ كـ `false` افتراضيًا.
- `UserAndRoleSeeder.php` يحتوي كلمات مرور معروفة بدون حارس `app()->isProduction()` لمنع تشغيله سهوًا في الإنتاج.

Evidence:
مراجعة الكود المباشرة (`Track 2` `[T2-10]` و`Track 5` `[T5-10]`).

Source -> Sink:
Concurrent `/api/nova/*` calls -> Non-atomic `NovaPlanGate` -> Quota overshoot & raw exception message leaked; Production seeder accidentally run -> Known weak credentials inserted.

Existing Protections Checked:
معظم مسارات Nova مقيدة بـ `store_manager` (باستثناء `/api/nova/voice-command` المقيدة بـ `auth:sanctum` فقط).

Attack Scenario (Safe / Bounded):
يرسل مستخدم طلبات متزامنة لـ `/api/nova/*` لتجاوز الحصة الشهرية واستهلاك رصيد LLM، أو يُشغَّل `db:seed` سهوًا في بيئة الإنتاج فيُنشئ حسابات بكلمات مرور معروفة.

Blast Radius & Business Impact:
تجاوز تكاليف AI، تسرب تفاصيل تقنية داخلية في رسائل الخطأ، وضعف حماية دخول السوبر أدمن.

Fix:
1. إضافة `throttle` وحجز ذري (Redis Lua/Atomic Counter أو DB Lock) في `NovaPlanGate`، وتوحيد صلاحيات `/api/nova/voice-command`، واستبدال `$e->getMessage()` برسالة خطأ عامة وتسجيل التفاصيل في اللوج الداخلي فقط.
2. جعل `enforce_super_admin_2fa` مفعّلًا افتراضيًا في الإنتاج (`true`)، ومنع `UserAndRoleSeeder` من العمل في `app()->isProduction()` (`if (app()->isProduction()) throw ...`).

Retest & Regression Test:
اختبارات PHPUnit تثبت: (1) إخفاء تفاصيل الاستثناء في استجابات Nova، (2) رفض تشغيل `UserAndRoleSeeder` عند `APP_ENV=production`، و(3) تفعيل `enforce_super_admin_2fa` افتراضيًا.

Priority: Medium

Fix Prompt:
On a dedicated branch, harden Nova AI rate/quota/error handling, default Super-Admin 2FA, and production seeder guards:
- Allowed files: apps/backend/routes/api.php, apps/backend/app/Http/Controllers/Api/NovaAiController.php, apps/backend/app/Services/Nova/NovaPlanGate.php, apps/backend/database/seeders/UserAndRoleSeeder.php, apps/backend/tests/Feature/Security/NovaAndSeederHardeningTest.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Add `throttle`, atomic quota reservation, and consistent RBAC on `/api/nova/*` (including `/api/nova/voice-command`); never expose raw `$e->getMessage()` to API clients.
  2. Default `enforce_super_admin_2fa` to enabled in production and guard `UserAndRoleSeeder` to abort when `app()->isProduction()`.
  3. Add PHPUnit tests covering these guards.
```
