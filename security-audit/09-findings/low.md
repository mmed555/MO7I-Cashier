# 09 — الثغرات منخفضة الخطورة المؤكدة (Confirmed Low Findings)

> **إجمالي الثغرات منخفضة الخطورة المؤكدة:** **8 ثغرات** (`MO7I-SEC-029`–`MO7I-SEC-036`)

---

## MO7I-SEC-029

```text
Finding ID: MO7I-SEC-029
Title: Flutter Desktop/Mobile Updater (muqtaren_updates) Lacks Cryptographic Manifest Signing & SHA-256 Enforcement, and Windows Admin Installer Is Unsigned in Script
Status: Confirmed
Severity: Low
Evidence Label: [measured]
CVSS 4.0: 4.8 (CVSS:4.0/AV:N/AC:H/AT:P/PR:N/UI:R/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N)
CWE: CWE-494 (Download of Code Without Integrity Check) / CWE-345
OWASP Category: OWASP A08:2021 (Software and Data Integrity Failures) / OWASP MASVS-RESILIENCE

Affected Component: Flutter Desktop & Mobile (`packages/muqtaren_updates`, `scripts/windows/`)
Affected File: packages/muqtaren_updates/lib/src/{channel,discovery,manifest,prompt}.dart, scripts/windows/muqtaren-cashier.iss, scripts/windows/build-and-publish.ps1
Affected Line: manifest.dart / discovery.dart; muqtaren-cashier.iss (`PrivilegesRequired=admin`)
Affected Function / Class: Update manifest parser & installer launcher
Affected Endpoint / Route: `https://releases.muqtaren.com/*/update.json`
Lower-Trust Principal (Attacker Role): Attacker who compromises `releases.muqtaren.com` origin (co-located on VPS) or performs TLS MITM
Crossed Trust Boundary: TB-12 (Update CDN -> Admin-Privileged Windows/Android Installer)
Affected Principal / Tenant: All Flutter Desktop & Mobile POS workstations

Plain Arabic Explanation:
تعتمد حزمة التحديثات `packages/muqtaren_updates` على HTTPS وحده مع السماح بقائمة نطاقات آمنة، لكنها لا تتحقق من توقيع رقمي (مثل Ed25519) لملف `update.json` ولا تتحقق إلزاميًا من تجزئة `sha256` للحزمة المحمّلة قبل تشغيل المثبّت، كما يطلب مثبّت Windows (`muqtaren-cashier.iss`) صلاحيات `admin` دون تحقق توقيع Authenticode.

Where & Why:
مع أن الحزمة تفرض HTTPS ولا تعطّل شهادات TLS (حماية جيدة)، فإن استضافة `releases.muqtaren.com` على نفس خادم التطبيق مع غياب التوقيع الرقمي لـ `update.json` وعدم فحص `sha256` تجعل أي اختراق لمصدر التحديثات قادرًا على توزيع مثبّت خبيث بصلاحية Administrator.

Evidence:
مراجعة الكود المباشرة (`Track 6`, `[T6-07]` وCoverage Critic حول `scripts/windows/muqtaren-cashier.iss`).

Source -> Sink:
`update.json` from `releases.muqtaren.com` -> `muqtaren_updates` (no signature/SHA-256 verification) -> Admin installer execution.

Existing Protections Checked:
تفرض الحزمة HTTPS بنطاقات معتمدة ولا تستخدم `badCertificateCallback`، لكنها تفتقر لتوقيع التحديثات End-to-End.

Attack Scenario (Safe / Bounded):
في حال اختراق خادم التحديثات، يستبدل المهاجم `update.json` ومثبّت Windows فيقوم عملاء الكاشير بتثبيت ملف غير موقّع بصلاحيات مدير النظام.

Blast Radius & Business Impact:
خطر سلسلة إمداد على جميع أجهزة نقاط البيع المكتبية والمحمولة.

Fix:
توقيع `update.json` بمفتاح Ed25519 غير متصل بالإنترنت (مع تضمين المفتاح العام داخل التطبيق)، فرض مطابقة `sha256` للمثبّت قبل تشغيله، توقيع مثبّت Windows بشهادة Authenticode، وعزل `releases.muqtaren.com` على Object Storage/CDN منفصل.

Retest & Regression Test:
اختبار Dart unit test يرفض أي `update.json` بتوقيع غير صالح أو ملف بـ `sha256` غير مطابق.

Priority: Low

Fix Prompt:
On a dedicated branch, add Ed25519 manifest signature and SHA-256 binary verification to `packages/muqtaren_updates`:
- Allowed files: packages/muqtaren_updates/lib/**, packages/muqtaren_updates/test/**, scripts/windows/build-and-publish.ps1.
- Forbidden files: Do not modify backend files or lockfiles.
- Requirements:
  1. Require and verify an Ed25519 signature over `update.json` against an embedded public key and verify downloaded artifact `sha256` before launching the installer.
  2. Add Dart unit tests for invalid signature and mismatched hash rejection.
```

---

## MO7I-SEC-030

```text
Finding ID: MO7I-SEC-030
Title: Flutter Local SQLite Retained Unencrypted After Logout, Android allowBackup Default True, and Release Signing Debug Fallback
Status: Confirmed
Severity: Low
Evidence Label: [measured]
CVSS 4.0: 3.9 (CVSS:4.0/AV:P/AC:L/AT:N/PR:N/UI:N/VC:M/VI:N/VA:N/SC:N/SI:N/SA:N)
CWE: CWE-312 (Cleartext Storage of Sensitive Information) / CWE-530
OWASP Category: OWASP MASVS-STORAGE

Affected Component: Flutter Desktop & Mobile (`packages/muqtaren_sync`, `apps/mobile`)
Affected File: packages/muqtaren_sync/lib/**, apps/mobile/android/app/src/main/AndroidManifest.xml, apps/mobile/android/app/build.gradle.kts
Affected Line: Track 6 `[T6-08]` verified storage & Android manifest/gradle lines
Affected Function / Class: Local SQLite DB / logout handler / Android manifest & Gradle signingConfig
Affected Endpoint / Route: Local device filesystem / Android ADB backup
Lower-Trust Principal (Attacker Role): Local physical attacker with access to a shared POS workstation or lost mobile device
Crossed Trust Boundary: TB-12 (Device Local Storage -> Cached Customer/Sales Data)
Affected Principal / Tenant: Cached offline sales, customer names/phones, and pricing on local devices

Plain Arabic Explanation:
بينما تحفظ تطبيقات Flutter توكنات Sanctum بشكل آمن داخل `FlutterSecureStorage` (حماية إيجابية مؤكدة)، تبقى قاعدة بيانات المزامنة المحلية SQLite (`muqtaren_sync`) غير مشفرة ولا تُمسح عند تسجيل الخروج، كما أن ملف `AndroidManifest.xml` يترك `android:allowBackup` على قيمته الافتراضية (`true`) وملف `build.gradle.kts` يتراجع لتوقيع `debug` في حال غياب `key.properties`.

Where & Why:
عدم مسح قاعدة البيانات المحلية عند Logout يبقي بيانات متجر سابق مقروءة على جهاز مشترك، و`allowBackup` الافتراضي قد يسمح بنسخ بيانات التطبيق احتياطيًا.

Evidence:
مراجعة الكود المباشرة (`Track 6`, `[T6-08]`).

Source -> Sink:
Offline sync cache -> Plaintext SQLite file on disk (persists across logout) / Android backup.

Existing Protections Checked:
توكنات Sanctum محمية بـ `FlutterSecureStorage` (آمنة).

Attack Scenario (Safe / Bounded):
مستخدم آخر على جهاز كاشير مشترك أو مالك جديد لهاتف مفقود يقرأ ملف SQLite المحلي لاستخراج بيانات العملاء والفواتير المخزنة محليًا.

Blast Radius & Business Impact:
تسرب محدود محليًا لبيانات المبيعات والعملاء المخزنة للعمل دون إنترنت.

Fix:
مسح قاعدة بيانات SQLite المحلية (أو عزلها وتشفيرها بـ SQLCipher بمفتاح في `FlutterSecureStorage`) عند تسجيل الخروج، وضبط `android:allowBackup="false"` في `AndroidManifest.xml`، وفشل بناء `release` في `build.gradle.kts` بدل التراجع إلى مفتاح `debug` عند غياب `key.properties`.

Retest & Regression Test:
فحص `AndroidManifest.xml` و`build.gradle.kts` واختبار مسح/تشفير SQLite عند `logout()`.

Priority: Low

Fix Prompt:
On a dedicated branch, harden Flutter local storage and Android build security:
- Allowed files: apps/mobile/android/app/src/main/AndroidManifest.xml, apps/mobile/android/app/build.gradle.kts, packages/muqtaren_sync/lib/**, apps/desktop/lib/auth/sanctum_auth.dart, apps/mobile/lib/auth/sanctum_auth.dart.
- Forbidden files: Do not modify backend files or lockfiles.
- Requirements:
  1. Set `android:allowBackup="false"` and fail release Gradle builds instead of falling back to debug signing when `key.properties` is missing.
  2. Wipe (or SQLCipher-encrypt per tenant) local SQLite data on logout/tenant switch.
```

---

## MO7I-SEC-031

```text
Finding ID: MO7I-SEC-031
Title: Missing HTTP Security Headers in next.config.ts and Missing Secure Flag on casher_token Cookie
Status: Confirmed
Severity: Low
Evidence Label: [measured]
CVSS 4.0: 3.7 (CVSS:4.0/AV:N/AC:H/AT:P/PR:N/UI:R/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N)
CWE: CWE-693 (Protection Mechanism Failure) / CWE-614 (Sensitive Cookie in HTTPS Session Without 'Secure' Attribute)
OWASP Category: OWASP A05:2021 (Security Misconfiguration)

Affected Component: Web (Next.js 16)
Affected File: apps/web/next.config.ts, apps/web/src/lib/api.ts
Affected Line: apps/web/next.config.ts:8-24; apps/web/src/lib/api.ts:135-138
Affected Function / Class: Next.js config (`headers()` absent), `setAuthToken()` cookie setter
Affected Endpoint / Route: All Next.js web routes
Lower-Trust Principal (Attacker Role): Network MITM or clickjacking attacker
Crossed Trust Boundary: TB-12 (Browser Transport & Framing Policy)
Affected Principal / Tenant: Web dashboard and storefront users

Plain Arabic Explanation:
لا يعرّف ملف `apps/web/next.config.ts` أي ترويسات أمان HTTP (مثل `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`)، كما يضبط `apps/web/src/lib/api.ts:136-138` كوكي الجلسة `casher_token` دون سمة `Secure` (مما قد يرسلها عبر HTTP غير مشفر إذا وُجد طلب غير HTTPS).

Where & Why:
الاعتماد الكلي على ترويسات Nginx الخارجية غير الموجودة في المستودع (`MO7I-NV-001`) يترك التطبيق دون دفاع في الكود، وضبط `document.cookie` يغفل إضافة `; Secure` عندما يكون البروتوكول `https:`.

Evidence:
مراجعة الكود المباشرة (`Track 6`, `[T6-09]`, `apps/web/next.config.ts:8-24`, `apps/web/src/lib/api.ts:135-138`).

Source -> Sink:
Next.js HTTP responses (no security headers) & `document.cookie` without `Secure` flag.

Existing Protections Checked:
الواجهة تضبط `SameSite=Lax` على الكوكي، وتفترض أن Nginx/Cloudflare يفرضان HTTPS وHSTS (قيد التحقق في `MO7I-NV-001`).

Attack Scenario (Safe / Bounded):
تضمين واجهة لوحة التحكم داخل `<iframe>` لهجوم Clickjacking (إذا لم يمنعه Nginx)، أو إرسال كوكي الجلسة على اتصال HTTP منخفض الأمان.

Blast Radius & Business Impact:
ضعف طبقة الحماية في المتصفح (Clickjacking / MIME sniffing / downgrade exposure).

Fix:
إضافة دالة `async headers()` في `apps/web/next.config.ts` تفرض `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, وسياسة `Content-Security-Policy` مناسبة، وإضافة `; Secure` عند `window.location.protocol === 'https:'` في `api.ts` (كخطوة فورية قبل الانتقال إلى `HttpOnly` cookies في `MO7I-INFO-002`).

Retest & Regression Test:
فحص ترويسات الاستجابة وكود `api.ts` للتأكد من وجود الترويسات الأمنية وسمة `Secure`.

Priority: Low

Fix Prompt:
On a dedicated branch, add HTTP security headers in `apps/web/next.config.ts` and the `Secure` cookie attribute in `apps/web/src/lib/api.ts`:
- Allowed files: apps/web/next.config.ts, apps/web/src/lib/api.ts.
- Forbidden files: Do not modify backend files or lockfiles.
- Requirements:
  1. Add `headers()` to `next.config.ts` with `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and a compatible baseline `Content-Security-Policy`.
  2. Append `; Secure` whenever setting auth cookies over HTTPS in `apps/web/src/lib/api.ts`.
```

---

## MO7I-SEC-032

```text
Finding ID: MO7I-SEC-032
Title: Minor Client-Side Navigation, Third-Party QR Metadata Leak, and Flutter ESC/POS Control-Byte Injection
Status: Confirmed
Severity: Low
Evidence Label: [measured]
CVSS 4.0: 3.5 (CVSS:4.0/AV:N/AC:H/AT:N/PR:L/UI:R/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N)
CWE: CWE-601 (Open Redirect) / CWE-200 / CWE-74 (Control Character Injection)
OWASP Category: OWASP A03:2021

Affected Component: Web (`apps/web`) & Flutter (`packages/muqtaren_print`)
Affected File: apps/web/public/sw-notifications.js, apps/web/src/components/nova/nova-ai-drawer.tsx, apps/web/src/components/* (api.qrserver.com), packages/muqtaren_print/lib/src/esc_pos.dart
Affected Line: esc_pos.dart:20-58; Track 6 `[T6-11]` & `[T6-12]`
Affected Function / Class: Service Worker notification click handler, Nova drawer action navigation, QR generator, `EscPos.buildReceipt()`
Affected Endpoint / Route: Browser Service Worker / Nova AI Drawer / Thermal Receipt Printing
Lower-Trust Principal (Attacker Role): Malicious notification/AI payload or tampered product name
Crossed Trust Boundary: TB-12 (Dynamic Text -> Browser Navigation / External QR Service / ESC-POS Thermal Printer)
Affected Principal / Tenant: Cashier/Admin browser navigation and thermal printer state

Plain Arabic Explanation:
أربع ملاحظات دفاعية منخفضة الخطورة في الواجهات: (1) معالج النقر في `sw-notifications.js` يقبل روابط تبدأ بـ `//` (مثل `//evil.com` — protocol-relative redirect)، (2) يستدعي `nova-ai-drawer.tsx` دالة `router.push()` على رابط قادم من استجابة AI دون التحقق أنه مسار داخلي آمن يبدأ بـ `/` وحيدة، (3) إرسال بيانات لتوليد رمز QR عبر خدمة طرف ثالث خارجية (`api.qrserver.com`) بدل توليده محليًا، و(4) في `packages/muqtaren_print/lib/src/esc_pos.dart:20-58`، تُكتب النصوص الديناميكية (اسم المنتج/الفاتورة/التذييل) مباشرة في تيار أوامر ESC/POS دون تصفية محارف التحكم (`< 0x20` مثل `0x1B` ESC) مما قد يطلق أمر فتح الدرج النقدي أو قطع الورق من نص منتج.

Where & Why:
غياب التصفية الدقيقة للروابط الداخلية (التحقق من `startsWith('/') && !startsWith('//')`)، والاعتماد على خدمة خارجية لـ QR، وعدم تنقية بايتات التحكم قبل تشفير UTF-8 في `EscPos`.

Evidence:
مراجعة الكود المباشرة (`Track 6`, `[T6-11]` و`[T6-12]`).

Source -> Sink:
Notification URL / AI action URL -> `clients.openWindow` / `router.push`; Product name bytes -> ESC/POS printer stream.

Existing Protections Checked:
تم التحقق من سلامة جميع مسارات إعادة التوجيه في صفحات تسجيل الدخول (`(auth)/login`, `super-admin/login` — مسجلة في `10-false-positives.md`).

Attack Scenario (Safe / Bounded):
اسم منتج يحتوي على تسلسل بايتات `ESC p` يؤدي لفتح الدرج النقدي عند طباعة الإيصال، أو إشعار يحتوي رابطًا نسبيًا للبروتوكول يوجّه المستخدم لموقع خارجي.

Blast Radius & Business Impact:
أثر محدود (توجيه خارجي محدود أو تلاعب بسلوك الطابعة الحرارية/تسرب محتوى QR لخدمة خارجية).

Fix:
1. التحقق الصارم من أن جميع روابط التنقل تبدأ بـ `/` ولا تبدأ بـ `//` وتقع ضمن نفس `self.location.origin`.
2. توليد رموز QR محليًا داخل المتصفح بمكتبة client-side بدلاً من `api.qrserver.com`.
3. في `EscPos.buildReceipt()`، إزالة كافة محارف التحكم (`< 0x20` و`0x7F` باستثناء الأسطر الجديدة المقصودة) من الحقول النصية قبل إرسالها للطابعة.

Retest & Regression Test:
اختبارات وحدة لـ `sw-notifications.js` و`nova-ai-drawer.tsx` و`EscPos.buildReceipt()` مع مدخلات `//evil.com` وبايت `0x1B`.

Priority: Low

Fix Prompt:
On a dedicated branch, fix protocol-relative redirect checks, local QR generation, and ESC/POS control-byte sanitization:
- Allowed files: apps/web/public/sw-notifications.js, apps/web/src/components/nova/nova-ai-drawer.tsx, packages/muqtaren_print/lib/src/esc_pos.dart.
- Forbidden files: Do not modify backend files or lockfiles.
- Requirements:
  1. Enforce same-origin strict relative path checks (`/^\/[^/\\]/`) in Service Worker and Nova AI drawer navigation.
  2. Strip ASCII control bytes `< 0x20` and `0x7F` from dynamic receipt text fields in `EscPos.buildReceipt()`.
  3. Replace external `api.qrserver.com` calls with local QR generation where feasible.
```

---

## MO7I-SEC-033

```text
Finding ID: MO7I-SEC-033
Title: CSV Formula Injection (CWE-1236) and Unsanitized Export Filename in ReportEngineController::export()
Status: Confirmed
Severity: Low
Evidence Label: [measured]
CVSS 4.0: 3.4 (CVSS:4.0/AV:N/AC:H/AT:N/PR:L/UI:R/VC:L/VI:L/VA:N/SC:L/SI:L/SA:N)
CWE: CWE-1236 (Improper Neutralization of Formula Elements in a CSV File)
OWASP Category: OWASP A03:2021 (Injection)

Affected Component: Backend (Report Engine CSV Export)
Affected File: apps/backend/app/Http/Controllers/Api/ReportEngineController.php
Affected Line: Track 4 `[T4-11]` verified `export()` method
Affected Function / Class: ReportEngineController::export()
Affected Endpoint / Route: Report CSV export endpoint
Lower-Trust Principal (Attacker Role): Storefront customer or low-privilege user entering a crafted name/note exported later by an accountant
Crossed Trust Boundary: TB-07 -> Accountant Excel/Spreadsheet Client
Affected Principal / Tenant: Finance/accounting staff opening exported CSV reports in Microsoft Excel

Plain Arabic Explanation:
عند تصدير التقارير بصيغة CSV في `ReportEngineController::export()`، تُكتب قيم الحقول النصية (مثل أسماء العملاء أو المنتجات أو الملاحظات) دون تحييد الخلايا التي تبدأ بعلامات الصيغ (`=`, `+`, `-`, `@`, `\t`, `\r`)، مما قد يتسبب في تنفيذ معادلات غير مرغوبة عند فتح الملف في Excel، كما يُفضّل تعقيم اسم الملف المصدّر في ترويسة `Content-Disposition`.

Where & Why:
غياب دالة تغليف خلايا CSV التي تسبق الخلايا البادئة بـ `=`, `+`, `-`, `@` بعلامة اقتباس مفردة `'` (مع استثناء الأرقام السالبة الحقيقية).

Evidence:
مراجعة الكود المباشرة (`Track 4`, `[T4-11]`).

Source -> Sink:
Customer/Product name starting with `=`/`+`/`@` -> `fputcsv()` without formula neutralization -> Opened in Excel.

Existing Protections Checked:
تم التحقق من سلامة جميع استعلامات `ReportEngineController` من SQL Injection (مسجلة في `10-false-positives.md`).

Attack Scenario (Safe / Bounded):
يسجل عميل عبر المتجر العام اسمه مبدوءًا بصيغة جدول بيانات، ثم يصدّر المحاسب تقرير المبيعات ويفتحه في Excel فتُفسَّر الخلية كمعادلة.

Blast Radius & Business Impact:
محدود بفتح ملفات CSV في برامج الجداول الإلكترونية دون تحذيرات الأمان.

Fix:
تطبيق دالة مساعدة لتحييد صيغ CSV لكل قيمة نصية تبدأ بـ `=`, `+`, `-`, `@`, `\t`, `\r` (بإضافة بادئة `'`) وتعقيم اسم ملف التنزيل بالأحرف المسموحة فقط `[A-Za-z0-9._-]`.

Retest & Regression Test:
اختبار PHPUnit لتصدير CSV يتضمن خلية تبدأ بـ `=SUM(1,1)` والتأكد من تحييدها في المخرج.

Priority: Low

Fix Prompt:
On a dedicated branch, neutralize CSV formula cells and sanitize export filenames in `ReportEngineController::export()`:
- Allowed files: apps/backend/app/Http/Controllers/Api/ReportEngineController.php, apps/backend/tests/Feature/Security/CsvExportSanitizationTest.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Prefix string cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` (excluding genuine numeric values) with a single quote `'`.
  2. Sanitize `Content-Disposition` filename strictly to `[A-Za-z0-9._-]` and add PHPUnit test.
```

---

## MO7I-SEC-034

```text
Finding ID: MO7I-SEC-034
Title: Saqr Voice Untrusted page_context Prompt Concatenation & Unthrottled 24-Second Notification SSE Stream
Status: Confirmed
Severity: Low
Evidence Label: [measured]
CVSS 4.0: 4.3 (CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:N/VI:L/VA:L/SC:N/SI:N/SA:N)
CWE: CWE-77 / CWE-400
OWASP Category: OWASP LLM01:2025 / OWASP API4:2023

Affected Component: Backend (Saqr Voice + Notification SSE)
Affected File: apps/backend/app/Services/Saqr/SaqrVoiceSessionService.php, apps/backend/app/Http/Controllers/Api/NotificationController.php
Affected Line: SaqrVoiceSessionService.php:102-105; NotificationController.php:157-223, 836-895
Affected Function / Class: SaqrVoiceSessionService::startSession(), NotificationController::{stream,sendTest}()
Affected Endpoint / Route: POST /api/saqr/voice/session/start, GET /api/notifications/stream, POST /api/notifications/test
Lower-Trust Principal (Attacker Role): Authenticated tenant user
Crossed Trust Boundary: TB-11 & TB-07 (Client Context -> Voice System Prompt / PHP-FPM Worker Pool)
Affected Principal / Tenant: Voice session prompt integrity and PHP-FPM worker availability

Plain Arabic Explanation:
تدمج خدمة صقر الصوتي (`SaqrVoiceSessionService.php:102-105`) حقل `page_context` القادم من العميل مباشرة في تعليمات النظام (System Instructions) دون حصره في قائمة صفحات مسموحة، كما يحجز مسار البث الحي للإشعارات (`GET /api/notifications/stream`) عامل PHP-FPM لمدة 24 ثانية (`sleep(3)`) بلا حد أقصى للاتصالات المتزامنة لكل مستخدم أو `throttle`، وهو ما يسهّل استنفاد عمال PHP-FPM عند فتح عدة اتصالات متوازية.

Where & Why:
حقل `page_context` نص حر بدل Enum، ومسار SSE يحجز عمليات PHP-FPM المتزامنة بدون سقف أو معدل طلبات.

Evidence:
مراجعة الكود المباشرة (`Track 5`, `[T5-14a]` و`[T5-14b]`).

Source -> Sink:
Client `page_context` -> concatenated into voice system instructions; Parallel GET `/api/notifications/stream` -> PHP-FPM worker exhaustion.

Existing Protections Checked:
المساران يتطلبان `auth:sanctum`، وحين تُغلق صلاحيات أدوات صقر في `MO7I-SEC-013` يصبح أثر `page_context` محصورًا في سلوك المحادثة فقط.

Attack Scenario (Safe / Bounded):
مستخدم مصادق يفتح 30 اتصالاً متزامناً على `/api/notifications/stream` فيشغل جميع عمال PHP-FPM لمدة 24 ثانية متكررة.

Blast Radius & Business Impact:
بطء أو استنفاد عمال PHP-FPM وتأثير محدود على توجيه المساعد الصوتي.

Fix:
حصر `page_context` في قائمة بيضاء (Enum) لأسماء الشاشات المعروفة، وإضافة `throttle` وحد أقصى لاتصال SSE واحد نشط لكل مستخدم عبر قفل Redis (أو ترحيل SSE إلى خادم غير حاجز مثل Mercure/Reverb).

Retest & Regression Test:
اختبار PHPUnit يرفض `page_context` خارج القائمة المسموحة ويفرض `429` على طلبات SSE و`/api/notifications/test` المتكررة.

Priority: Low

Fix Prompt:
On a dedicated branch, allowlist `page_context` in SaqrVoiceSessionService and rate-limit notification SSE/test endpoints:
- Allowed files: apps/backend/app/Services/Saqr/SaqrVoiceSessionService.php, apps/backend/app/Http/Controllers/Api/NotificationController.php, apps/backend/routes/api.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Validate `page_context` against a strict allowlist of known UI routes/screens.
  2. Apply `throttle` and per-user Redis concurrency limit (max 1–2 active streams) on `GET /api/notifications/stream` and `POST /api/notifications/test`.
```

---

## MO7I-SEC-035

```text
Finding ID: MO7I-SEC-035
Title: Defense-in-Depth Multi-Tenant Code Hygiene (Missing Tenant::$hidden, Hardcoded tenant_id ?? 1 Fallbacks, Unscoped exists: Rules & BelongsToTenant::creating Behavior)
Status: Confirmed
Severity: Low
Evidence Label: [measured]
CVSS 4.0: 3.1 (CVSS:4.0/AV:N/AC:H/AT:P/PR:L/UI:N/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N)
CWE: CWE-200 / CWE-284
OWASP Category: OWASP A01:2021 / OWASP API3:2023

Affected Component: Backend (Models & Validation Hygiene)
Affected File: apps/backend/app/Models/Tenant.php, apps/backend/app/Models/Traits/BelongsToTenant.php, apps/backend/app/Http/Controllers/AuthController.php, various FormRequests/Controllers
Affected Line: Tenant.php:11-31; AuthController.php:130, 218, 256; BelongsToTenant.php (`creating` hook)
Affected Function / Class: Tenant serialization, `BelongsToTenant::bootBelongsToTenant()`, validation `exists:` rules
Affected Endpoint / Route: Auth responses & tenant write validators
Lower-Trust Principal (Attacker Role): Authenticated tenant user
Crossed Trust Boundary: TB-02 (Defense-in-Depth Multi-Tenant Hygiene)
Affected Principal / Tenant: Tenant metadata hygiene & future regression prevention

Plain Arabic Explanation:
إضافة إلى الثغرات الحرجة والعالية الموثقة منفردًا، رُصدت أربع نقاط نظافة معمارية لتقوية العزل: (1) نموذج `Tenant` لا يحتوي على `$hidden` مما يُظهر `nova_settings` حتى في استجابات المصادقة المشروعة (`AuthController.php:130,218,256`)، (2) وجود مواضع احتياطية `tenant_id ?? 1` قد تنسب سجلات سهوًا للمتجر رقم 1 عند فقدان السياق، (3) بعض قواعد التحقق `exists:table,id` غير مقيدة بشرط `tenant_id` (ما يسمح بكشف وجود معرّف في متجر آخر عبر رسائل التحقق)، و(4) دالة `BelongsToTenant::creating` تعيّن `tenant_id` فقط عندما يكون فارغًا (`empty($model->tenant_id)`) — ورغم أنه لم يُثبت وجود `$request->all()` مباشر يتيح التلاعب به حاليًا، فإن فرض الإلزام من `current_tenant_id` يمنع أي ثغرة مستقبلية.

Where & Why:
غياب `$hidden` على `Tenant`، واستخدام `Rule::exists()` بدون `->where('tenant_id', $tenantId)`، ووجود `?? 1` كقيمة افتراضية في مسارات قديمة.

Evidence:
مراجعة الكود المباشرة (`Track 1` `[T1-NV-01]`, `[T1-NV-02]` و`Track 5` `[T5-13]`).

Source -> Sink:
Auth JSON / Validation errors / Missing tenant context -> Minor metadata exposure or fallback to tenant #1.

Existing Protections Checked:
لم يُعثر على أي Mass-Assignment خام (`$request->all()`) يمرر `tenant_id` مباشرة من الطلب إلى `BelongsToTenant::creating`.

Attack Scenario (Safe / Bounded):
مستخدم مصادق يجرب معرّفات رقمية في حقول `exists:` لمعرفة وجود سجل في جدول ما، أو عملية خلفية تفتقد سياق المتجر تكتب في `tenant_id = 1`.

Blast Radius & Business Impact:
أثر مباشر منخفض، لكن إصلاحه يغلق ثغرات مستقبلية محتملة.

Fix:
إضافة `$hidden` لـ `Tenant` (يُعالج مع `MO7I-SEC-011`)، إزالة كافة `?? 1` وإلقاء استثناء صريح عند غياب `current_tenant_id`، إنشاء قاعدة `TenantExists` لاستخدامها بدل `exists:` غير المقيدة، ورفض أي محاولة لتمرير `tenant_id` مخالف لـ `current_tenant_id` في `BelongsToTenant::creating` (ما لم يكن السياق Console/SuperAdmin صريحًا).

Retest & Regression Test:
اختبارات وحدة لـ `BelongsToTenant` و`Tenant::toArray()` والبحث عن `?? 1` للتأكد من إزالتها.

Priority: Low

Fix Prompt:
On a dedicated branch, harden multi-tenant model and validation hygiene:
- Allowed files: apps/backend/app/Models/Tenant.php, apps/backend/app/Models/Traits/BelongsToTenant.php, apps/backend/app/Rules/TenantExists.php, apps/backend/tests/Unit/Security/BelongsToTenantGuardTest.php.
- Forbidden files: Do not modify migrations or lockfiles.
- Requirements:
  1. Ensure `Tenant::$hidden` hides internal billing/AI/WhatsApp settings across all auth responses.
  2. Enforce `current_tenant_id` consistency inside `BelongsToTenant::creating` for HTTP requests and replace unsafe `?? 1` fallbacks with explicit exceptions.
  3. Add unit tests verifying guard behavior.
```

---

## MO7I-SEC-036

```text
Finding ID: MO7I-SEC-036
Title: Outdated Next.js / Frontend Dependencies (next@16.2.7, postcss, sharp) and Unguarded /api/rbac-test/* Diagnostic Routes in Production Route Table
Status: Confirmed
Severity: Low
Evidence Label: [measured]
CVSS 4.0: 3.1 (CVSS:4.0/AV:N/AC:H/AT:P/PR:L/UI:N/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N)
CWE: CWE-1395 / CWE-489 (Active Debug Code)
OWASP Category: OWASP A06:2021 / OWASP A05:2021

Affected Component: Web (`apps/web/package.json`) & Backend (`routes/api.php`)
Affected File: apps/web/package.json, package-lock.json, apps/web/package-lock.json, apps/backend/routes/api.php
Affected Line: apps/web/package.json:28 (`next@16.2.7`); apps/backend/routes/api.php (`/api/rbac-test/*` — 8 routes)
Affected Function / Class: Next.js package version & RBAC diagnostic test routes
Affected Endpoint / Route: `/api/rbac-test/*` (8 routes)
Lower-Trust Principal (Attacker Role): Authenticated tenant user probing RBAC diagnostics
Crossed Trust Boundary: TB-04 (Production API Surface Hygiene)
Affected Principal / Tenant: Frontend dependency hygiene and API surface minimization

Plain Arabic Explanation:
أظهر الفحص نقطتي نظافة وإصدارات منخفضتي الخطورة: (1) إصدار `next@16.2.7` (وكذلك `postcss` و`sharp`) متأخر عن أحدث الإصدارات الأمنية (`>=16.2.11`) — ورغم إثبات عدم قابلية الوصول للثغرات الحرجة (`CVE-2026-64645` وغيرها) في الإعداد الحالي لـ `next.config.ts` (مسجّلة في `10-false-positives.md`)، يجب الترقية لمنع التعرض عند تفعيل ميزات مستقبلية، و(2) بقاء 8 مسارات تشخيصية `/api/rbac-test/*` مسجّلة في جدول مسارات الإنتاج دون حارس بيئة (`app()->environment('local', 'testing')`).

Where & Why:
الاعتماديات متأخرة بإصدارات فرعية، ومسارات `rbac-test/*` مُسجَّلة بلا شرط بيئة في `routes/api.php`.

Evidence:
- `security-audit/11-dependency-audit.md` و`Track 6` (`1.1`) و`security-audit/evidence/routes-list.json` (وجود 8 مسارات `/api/rbac-test/*`).

Source -> Sink:
Production route table exposes `/api/rbac-test/*`; Outdated `next@16.2.7` in lockfiles.

Existing Protections Checked:
مسارات `rbac-test/*` محمية بـ `auth:sanctum` و`can_action:*` ولا تعدّل بيانات مالية، و`next.config.ts` يعطل تحسين الصور (`unoptimized: true`) ولا يستخدم Server Actions أو `'use cache'`.

Attack Scenario (Safe / Bounded):
يستخدم مهاجم مصادق مسارات `rbac-test/*` لاستكشاف مصفوفة الصلاحيات بدقة دون آثار جانبية، أو يتعرض التطبيق مستقبلًا لـ CVE في `next@16.2.7` عند إضافة `rewrites` ديناميكية.

Blast Radius & Business Impact:
توسيع غير ضروري لسطح الهجوم وديون صيانة أمنية.

Fix:
إزالة مسارات `/api/rbac-test/*` من الإنتاج (تغليفها بـ `if (app()->environment(['local', 'testing']))`)، وترقية `next` إلى `>=16.2.11` وتحديث `postcss`/`sharp` في `package-lock.json`.

Retest & Regression Test:
التحقق عبر `php artisan route:list` في وضع `APP_ENV=production` من اختفاء `/api/rbac-test/*`، والتحقق من `npm audit` بعد الترقية.

Priority: Low

Fix Prompt:
On a dedicated branch (with approval for lockfile update), gate `/api/rbac-test/*` to local/testing environments and upgrade `next` to >=16.2.11:
- Allowed files: apps/backend/routes/api.php, package.json, package-lock.json, apps/web/package.json, apps/web/package-lock.json.
- Forbidden files: Do not modify business logic controllers or migrations.
- Requirements:
  1. Wrap `/api/rbac-test/*` routes in `if (app()->environment(['local', 'testing']))`.
  2. Upgrade `next` to `>=16.2.11` and patch `postcss`/`sharp`, then verify `npm audit` and `php artisan route:list` under production config.
```
