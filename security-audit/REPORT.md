# التقرير الأمني الشامل النهائي — MUQTAREN Cashier (`MO7I-Cashier`)

> [!CAUTION]
> **تنبيه أمني تشغيلي إلزامي:** يحتوي مجلد `security-audit/` على تفاصيل دقيقة للثغرات الحرجة ومسارات الاستغلال وملفات الأدلة. **يُمنع منعًا باتًا رفع `security-audit/` إلى Git** أو إرساله عبر قنوات غير مشفّرة. تأكد من إدراجه في `.gitignore` المحلي أو حذفه بعد استنساخه في خزينة أمان داخلية.

---

## 1. الملخص التنفيذي والقرار النهائي (Executive Summary & Verdict)

| البند | القيمة المقاسة (`[measured]`) |
|---|---|
| **المشروع والفرع المرجعي** | `MO7I-Cashier` (`main` @ `90753df`) |
| **ملف التشغيل (Run Profile)** | `standard` (مراجعة شاملة + إثبات تجريبي معزول بـ PHPUnit + تحقق مستقل مزدوج في Phase 6) |
| **تاريخ إتمام المراجعة** | `2026-12-31` |
| **القرار النهائي للإطلاق (Release Verdict)** | **⛔ `NO-GO` — غير جاهز للإطلاق الإنتاجي** |
| **مؤشر الأمان الداخلي (Security Score)** | **`25 / 100`** *(محكوم بسقف `<= 40/100` لوجود ثغرات Critical مؤكدة)* |
| **الثغرات المؤكدة (`Confirmed`)** | **36 ثغرة:** **9 Critical** · **8 High** · **11 Medium** · **8 Low** *(+ 4 Informational)* |
| **بنود التحقق البيئي (`Needs Validation`)** | **5 بنود** *(بدون `Severity` — خارج المستودع، إلزامية قبل الـ `GO`)* |
| **الإنذارات الكاذبة / الضوابط السليمة المثبتة** | **16 عنصرًا** مُوثقًا في [`10-false-positives.md`](10-false-positives.md) |
| **نتيجة الإثبات التجريبي المعزول (`PHPUnit`)** | **18 / 18 اختبارًا ناجحًا (92 Assertion)** على نسخة معزولة خارج المستودع (`SQLite :memory:`) |

### لماذا القرار **`NO-GO`**؟
أثبت الفحص اليدوي العميق والتحقق التجريبي المعزول بـ PHPUnit — والمراجعَة المستقلة في المرحلة السادسة — وجود **كسر جوهري في أهم ركيزتين لأي منصة Multi-Tenant SaaS POS/ERP**:
1. **انهيار عزل تعدد المستأجرين (Multi-Tenant Isolation) وصلاحيات السوبر أدمن:**
   - يستطيع أي مستخدم من متجر A (حتى بحساب تجربة مجانية) قراءة بيانات أي متجر آخر B والكتابة فيها عبر ترويستي `X-Tenant-Slug` و`X-Tenant-Custom-Domain` (**`MO7I-SEC-001`**)، بينما يسرّب `GET /api/feedbacks` قائمة الـ `slug` لجميع المتاجر دون مصادقة (**`MO7I-SEC-011`**).
   - يكشف `GET /api/warranties/check` بدون مصادقة وبدون سياق متجر رموز فتح قفل أجهزة العملاء (`passcode`)، والهويات الوطنية، والجوالات، وأسعار التكلفة عبر جميع المتاجر (**`MO7I-SEC-002`**).
   - يستطيع موظفو المنصة محدودو الصلاحية (`support`/`billing`) الوصول إلى 65 مسارًا حساسًا تشمل النسخ الاحتياطي الكامل وتعطيل 2FA وإقفال مالك المنصة نفسه عبر Kill Switch (**`MO7I-SEC-003`**)، كما يحتفظ توكن الانتحال (`impersonation`) بكامل صلاحيات `owner` وينشئ حساب Backdoor دائم (**`MO7I-SEC-004`**).
2. **انهيار السلامة المالية، والمزامنة Offline، والفوترة، وعزل PDF/AI:**
   - تثق نقطة المزامنة `POST /api/sync/batch` (رغم أنها محمية بـ `auth:sanctum` ومعزولة بالمتجر) بأسعار العميل ومعامل التحويل `conversion_factor` (مما يعطّل خصم المخزون) وتعتمد الأجهزة المجهولة تلقائيًا ولا ترحّل قيود الخزنة أو دفتر الأستاذ (**`MO7I-SEC-005`**).
   - تتيح 6 ثغرات مؤكدة في POS والخزينة البيع بصفر ريال، ومضاعفة المرتجع والمخزون في طلب واحد، وإضافة `+50,000` للخزنة الرئيسية عبر إغلاق وردية مستخدم آخر، والسحب من `main_safe` عبر `safe-drop`، وتضخيم التحويلات عند تأكيدها، ومضاعفة الرصيد الافتتاحي (**`MO7I-SEC-006`**).
   - تتيح `POST /api/store/subscription/change-plan` الترقية المجانية لباقة Enterprise، وتقبل بوابة Paymob تزوير `order.data` ومبلغ `1 SAR` وإعادة الإرسال اللانهائية لتمديد الاشتراك (**`MO7I-SEC-007`**).
   - يُمرَّر Webhook Meta Cloud غير المصادق (بلا `X-Hub-Signature-256`) إلى Nova AI المتصل بكل الأدوات المالية السبع (**`MO7I-SEC-009`**)، كما يتيح تجاوز `CustomHtmlSanitizer` تنفيذ JavaScript وFull-Read SSRF عبر Gotenberg/Chromium (**`MO7I-SEC-010`**).

### شروط الانتقال إلى **`GO`** للإطلاق الإنتاجي
لا يجوز إطلاق المنصة للإنتاج العام قبل:
1. إغلاق جميع الـ **9 ثغرات `Critical`** والـ **8 ثغرات `High`** بالكامل مع اجتياز مجموعة اختبارات الانحدار الأمني (`14-retest-plan.md`).
2. إغلاق جميع بنود التحقق البيئي الـ **5 (`MO7I-NV-001`–`MO7I-NV-005`)** على خادم الإنتاج وبيئة Staging بقاعدة PostgreSQL 18.7 حقيقية.
3. إعادة تنفيذ تحقق مستقل (Retest) يثبت زوال كل سلسلة استغلال دون تراجع وظيفي.

---

## 2. مؤشر الأمان الداخلي حسب المجالات العشرة (Weighted Security Score)

> **قاعدة التسجيل:** أي مجال بحالة تغطية `partial` لم يحصل على درجته الكاملة، والناتج الإجمالي يخضع لسقف `<= 40/100` طالما بقيت أي ثغرة `Critical` مفتوحة.

| # | المجال الأمني | الوزن | الدرجة المقاسة | حالة التغطية | المبرر الرئيسي والأدلة |
|---|---|---:|---:|---|---|
| 1 | **Multi-Tenant Isolation & Authorization (RBAC / Super-Admin)** | 20 | **2** | `Code Covered / Live Nginx Partial` | `MO7I-SEC-001`, `002`, `003`, `004`, `011`, `019`, `020`, `027` (مثبتة بـ PHPUnit) |
| 2 | **Authentication, Sessions, POS PIN & Impersonation** | 12 | **3** | `Partial` (حسابات Prod الحيّة `NV`) | `MO7I-SEC-004`, `016`, `028` (غياب `throttle`، تصعيد `Store Admin`، تجاوز `cashier_id`، عدم انتهاء التوكن) |
| 3 | **Financial, POS/ERP & Offline Sync Business Logic** | 12 | **1** | `Partial` (بدون تزامن PG حي) | `MO7I-SEC-005`, `006`, `007`, `008`, `023` *(نقطة إيجابية: `MobileStockAuditController` آمن)* |
| 4 | **High-Risk Sinks (SSRF, PDF/Gotenberg, ZIP/SVG, Injection)** | 12 | **3** | `Partial` (بدون Gotenberg حي) | `MO7I-SEC-010`, `014`, `017`, `021`, `022` *(إيجابيات: 0 SQLi في 227 موضعًا، `BackupController` و`MediaController::show` آمنان)* |
| 5 | **API Security & Webhooks (Stripe/Paymob/WhatsApp)** | 10 | **2** | `Code Covered / Prod Secrets NV` | `MO7I-SEC-007`, `009`, `012`, `017` *(إيجابية: `WasenderWebhookController` آمن بـ `hash_equals`)* |
| 6 | **AI & Voice Security (Nova AI + Saqr Voice)** | 8 | **1** | `Partial` (بدون Red-Teaming حي لـ LLM) | `MO7I-SEC-009`, `013`, `014`, `017`, `028`, `034` |
| 7 | **Infrastructure, VPS/Nginx/Gotenberg & CI/CD** | 8 | **3** | `Partial` (الـ VPS الحي خارج المستودع) | `MO7I-SEC-010`, `015`, `025` *(إيجابيات: Gotenberg على `127.0.0.1`، Queue تحت `www`، 0 أخطاء `actionlint`)* |
| 8 | **Dependencies, Supply Chain & Secrets** | 7 | **4** | `Covered` (الكود/Git) | 0 أسرار مسربة في 363 التزامًا و0 CVEs في 7 `pubspec.lock`؛ خُصم لـ 4 CVEs قابلة للوصول في PHP (`MO7I-SEC-018`) و`next@16.2.7` (`036`) |
| 9 | **Frontend (Next.js 16) & Flutter Clients** | 6 | **4** | `Partial` (غياب Flutter SDK/`node_modules`) | 0 XSS/`dangerouslySetInnerHTML`، `FlutterSecureStorage` وTLS سليم؛ خُصم لـ `MO7I-SEC-024`, `026`, `029`, `030`, `031`, `032` |
| 10 | **Logging, Audit Trail & Incident Detection** | 5 | **2** | `Partial` (بدون فحص SIEM حي) | وجود `AuditLog`/`FraudAlert` إيجابي، لكن خُصم لتسريب OTP في `whatsapp_message_logs` وتجاوز `FraudAlert` وحذف التنبيهات البثية (`016`, `027`) |
| — | **الإجمالي** | **100** | **25 / 100** | **كافٍ لحكم `NO-GO` حاسم** | **حكم نهائي: `NO-GO`** |

---

## 3. نظرة معمارية وحدود الثقة (Architecture & Attack Surface Summary)

- **الوثائق المرجعية التفصيلية:** [`01-architecture.md`](01-architecture.md) · [`02-data-flow.md`](02-data-flow.md) · [`03-trust-boundaries.md`](03-trust-boundaries.md) · [`05-threat-model.md`](05-threat-model.md) · [`06-attack-surface.md`](06-attack-surface.md) · [`07-authorization-matrix.md`](07-authorization-matrix.md).
- **القياس التشغيلي الحقيقي (`security-audit/evidence/routes-list.json`):** يضم الباك إند **648 مسارًا فعليًا** (641 مسار API منها 41 بدون `Authenticate:sanctum`، و7 مسارات Web/Storage تتضمن مساري Laravel 13 `storage.local`)، و**132 Eloquent Model** (منها 103 مزودة بـ `BelongsToTenant` و13 تحمل `tenant_id` دونها، و128 تستخدم `$guarded = []`)، و**103 Migrations** (بـ 0 سياسات PostgreSQL RLS).
- **تصحيح مهم من التحقق التشغيلي:** أثبت `routes-list.json` أن `POST /api/sync/batch` و`GET /api/user` **محميان فعليًا بـ `Authenticate:sanctum`** عبر `HasMiddleware` داخل الـ Controller (تصحيحًا لمحلل المسارات الساكن في المرحلة 4).

---

## 4. ملخص المخاطر وجدول الثغرات المؤكدة (Risk Summary & Master Findings Index)

| التصنيف | العدد | الملف التفصيلي الكامل (يشمل CVSS 4.0 + Evidence + Fix + Fix Prompt مستقل) |
|---|---:|---|
| **Critical (`Confirmed`)** | **9** | [`09-findings/critical.md`](09-findings/critical.md) |
| **High (`Confirmed`)** | **8** | [`09-findings/high.md`](09-findings/high.md) |
| **Medium (`Confirmed`)** | **11** | [`09-findings/medium.md`](09-findings/medium.md) |
| **Low (`Confirmed`)** | **8** | [`09-findings/low.md`](09-findings/low.md) |
| **Informational** | **4** | [`09-findings/informational.md`](09-findings/informational.md) |
| **Needs Validation (بدون Severity)** | **5** | [`09-findings/needs-validation.md`](09-findings/needs-validation.md) |
| **False Positives / Verified Safe** | **16** | [`10-false-positives.md`](10-false-positives.md) |

### أ. جدول الثغرات الحرجة والعالية (17 ثغرة — بوابات `NO-GO`)

| ID | Severity | CVSS 4.0 | الدليل | الملخص الدقيق | الملف المرجعي |
|---|---|---:|---|---|---|
| **`MO7I-SEC-001`** | **Critical** | 9.4 | PHPUnit (`test_t1_01`) | تجاوز العزل العابر للمتاجر عبر `X-Tenant-Slug` و`X-Tenant-Custom-Domain` + غياب فحص `tenant_id` في `EnsureStoreManager` | [`critical.md`](09-findings/critical.md#mo7i-sec-001) |
| **`MO7I-SEC-002`** | **Critical** | 9.1 | PHPUnit (`test_t1_02`) | تسريب غير مصادق لـ `passcode` والهويات الوطنية وأسعار التكلفة عبر `warranties/check` + Oracle التعداد في `track/{ticketNumber}` | [`critical.md`](09-findings/critical.md#mo7i-sec-002) |
| **`MO7I-SEC-003`** | **Critical** | 9.3 | PHPUnit (`test_t2_01`) | استيلاء `support`/`billing` على 65 مسار `super_admin` (النسخ الاحتياطي، تعطيل 2FA، وإقفال `owner` عبر KillSwitch) | [`critical.md`](09-findings/critical.md#mo7i-sec-003) |
| **`MO7I-SEC-004`** | **Critical** | 9.1 | PHPUnit (`test_t2_02`) | احتفاظ توكن الانتحال (`impersonation`) بكامل صلاحيات `owner` وإنشاء حساب Backdoor والانتقال لمتاجر أخرى | [`critical.md`](09-findings/critical.md#mo7i-sec-004) |
| **`MO7I-SEC-005`** | **Critical** | 9.0 | PHPUnit (`test_f01`) | تلاعب مالي و`conversion_factor` واعتماد تلقائي للأجهزة المجهولة وغياب ترحيل GL/Safe في `POST /api/sync/batch` | [`critical.md`](09-findings/critical.md#mo7i-sec-005) |
| **`MO7I-SEC-006`** | **Critical** | 9.0 | PHPUnit (`test_f04..f07`) | 6 ثغرات POS/Treasury: بيع بصفر، مضاعفة المرتجع، `void` بلا قيد عكسي، `+50K` إغلاق وردية، `safe-drop` من `main_safe`، تضخيم تحويل ومضاعفة `opening_balance` | [`critical.md`](09-findings/critical.md#mo7i-sec-006) |
| **`MO7I-SEC-007`** | **Critical** | 9.1 | PHPUnit (`test_f02`, `f03`) | ترقية Enterprise مجانية عبر `change-plan` + تزوير `order.data`/المبلغ وإعادة الإرسال اللانهائية في Paymob Webhook + Fail-Open | [`critical.md`](09-findings/critical.md#mo7i-sec-007) |
| **`MO7I-SEC-009`** | **Critical** | 9.2 | PHPUnit (`test_t1_04`) + Code | Webhook Meta Cloud بلا توقيع `X-Hub-Signature-256` + Opt-Out DoS + ربط الرد التلقائي بجميع أدوات Nova المالية الـ 7 (Prompt Injection) | [`critical.md`](09-findings/critical.md#mo7i-sec-009) |
| **`MO7I-SEC-010`** | **Critical** | 9.1 | PHPUnit (`test_t4_01`) + Code | تجاوز `CustomHtmlSanitizer` (HTML/CSS/SVG) + Gotenberg/Chromium غير المحصّن ← JS Execution وFull-Read SSRF و`file://` | [`critical.md`](09-findings/critical.md#mo7i-sec-010) |
| **`MO7I-SEC-008`** | **High** *(Critical مع `001`)* | 8.6 | PHPUnit (`test_f08..f09`) | احتيال داخلي عبر `auth:sanctum`-only: تعديل أرصدة/خصم 100% للعملاء، اختطاف وتصفير COD لمناديب آخرين، وسكّ نقاط ولاء بلا حدود | [`high.md`](09-findings/high.md#mo7i-sec-008) |
| **`MO7I-SEC-011`** | **High** | 8.7 | PHPUnit (`test_t1_03`) | تفريغ غير مصادق لـ `Tenant` (الـ `slug`، `nova_settings`، Stripe/Paymob IDs) و`User` عبر `GET /api/feedbacks` | [`high.md`](09-findings/high.md#mo7i-sec-011) |
| **`MO7I-SEC-012`** | **High** | 7.5 | PHPUnit (`test_t1_05`) | تسريب `purchase_price` وهوامش الجملة والمنتجات المخفية بدون مصادقة عبر `GET /api/products` و`/api/product-families` | [`high.md`](09-findings/high.md#mo7i-sec-012) |
| **`MO7I-SEC-013`** | **High** | 7.5 | PHPUnit (`test_t2_03`) + Code | وصول الكاشير/السائق لرصيد الخزينة والأرباح وفواتير الموردين عبر `/api/saqr/voice/tool` و`/api/print/{type}/{id}/pdf` | [`high.md`](09-findings/high.md#mo7i-sec-013) |
| **`MO7I-SEC-014`** | **High** | 8.3 | PHPUnit (`test_t4_02`) + Code | SSRF عبر `nova_base_url` و`WebPushService` + تسريب `nova_api_key`/`WASENDER_PAT` + قراءة قرص `public` بلا نطاق في `DocumentDataBuilder` | [`high.md`](09-findings/high.md#mo7i-sec-014) |
| **`MO7I-SEC-016`** | **High** | 8.4 | PHPUnit (`test_t2_08..09`) + Code | تصعيد اسم الدور `"Store Admin"`، غياب `throttle`، تجاوز قفل `FraudAlert` بحذف `cashier_id`، توكن لا ينتهي، غياب إلغاء التوكن عند Reset، وOTP بنص واضح في اللوج | [`high.md`](09-findings/high.md#mo7i-sec-016) |
| **`MO7I-SEC-017`** | **High** | 7.8 | PHPUnit (`test_t1_06`) + Code | استنزاف مخزون متجر موقوف عبر المتجر العام، اختطاف جلسة واتساب المركزية بـ `message_type: otp`، تجاوز حصة Saqr Voice، وZip Bombs + ثغرات كوبون/محفظة رقمية | [`high.md`](09-findings/high.md#mo7i-sec-017) |
| **`MO7I-SEC-018`** | **High** | 7.5 | `composer audit` + Reachability | 4 ثغرات اعتماديات PHP قابلة للوصول (`tcpdf` SSRF، `symfony/http-foundation` ReDoS، `laravel/framework` DoS، `email-validator` CRLF) | [`high.md`](09-findings/high.md#mo7i-sec-018) |

### ب. ملخص الثغرات المتوسطة والمنخفضة والمعلوماتية
- **Medium (11 — [`09-findings/medium.md`](09-findings/medium.md)):** `MO7I-SEC-015` (تشغيل Next.js والـ Deploy كـ `root` — خُفّض من High في Phase 6)، `019` (`PushSubscription` hijack — مثبتة بـ PHPUnit `test_t1_07`)، `020` (`ThemePackageVersion` overwrite)، `021` (`ThemeSvgSanitizer`/TCPDF SVG)، `022` (`RemoteUrlSecurityGuard` DNS Rebinding TOCTOU)، `023` (سباقات تزامن HR/Payroll/AP/Quotations)، `024` (تجاوز `middleware.ts` لـ `/admin` وغياب حماية `/super-admin`)، `025` (SSH `ssh-keyscan` TOFU + 12 تنبيه `zizmor`)، `026` (مسار USB غير مقيد في `muqtaren_print` ← كتابة ملفات / UNC NTLM)، `027` (تسرب سياق Queue + حذف تنبيهات `user_id IS NULL` + `stamps/` عامة)، `028` (سباق حصة/أخطاء Nova AI + تعطيل 2FA افتراضيًا + `UserAndRoleSeeder`).
- **Low (8 — [`09-findings/low.md`](09-findings/low.md)):** `MO7I-SEC-029` (غياب توقيع Ed25519/SHA-256 في `muqtaren_updates` ومثبّت Windows)، `030` (SQLite غير ممسوح عند Logout + `allowBackup` + debug signing fallback)، `031` (ترويسات `next.config.ts` وغياب `Secure` على الكوكي)، `032` (`sw-notifications.js`, `nova-ai-drawer.tsx`, `api.qrserver.com`, وحقن ESC/POS)، `033` (CSV Formula Injection)، `034` (`page_context` وSSE 24s بلا حد)، `035` (`Tenant::$hidden`, `?? 1`, `exists:`, `BelongsToTenant::creating`)، `036` (`next@16.2.7` و`/api/rbac-test/*`).
- **Informational (4 — [`09-findings/informational.md`](09-findings/informational.md)):** `MO7I-INFO-001` (توصية PostgreSQL RLS)، `002` (توصية الانتقال إلى `HttpOnly` Cookies في الويب)، `003` (حوكمة 128 `$guarded = []` و339 `withoutGlobalScopes()`)، `004` (`storage.local` في Laravel 13 و`.npmrc`).

---

## 5. مصفوفة التغطية والقيود الصريحة (Coverage Matrix & Limitations)

- **الملخص النهائي (راجع [`08-coverage-matrix.md`](08-coverage-matrix.md)):** من أصل 21 وحدة فحص أساسية (`COV-01`–`COV-21`): **7 `covered`** و**14 `partial`**، ووحدة واحدة (`COV-22` — مجلد `reference/legacy-*`) `covered` للأسرار / `out_of_scope` للكود.
- **القيود والفجوات الصريحة (Explicit Blind Spots — كما قررها Coverage Critic في Phase 6):**
  1. **بيئة الـ VPS الحية خارج المستودع (`Needs Validation`):** ملفات Nginx على aaPanel، إعدادات Cloudflare WAF، قيم `.env` الإنتاجية، تدوير الحسابات الافتراضية في قاعدة الإنتاج، إعدادات PostgreSQL `pg_hba.conf` وRedis المشترك `requirepass`/ACLs، وجدار النار للـ VPS وحاوية Gotenberg، وحماية فرع `main` في GitHub، واستضافة `releases.muqtaren.com`.
  2. **غياب `flutter`/`dart` SDK و`node_modules/` داخل بيئة الفحص القرائية:** لم تعمل أوامر `flutter analyze`, `dart test`, `tsc`, `eslint`, `next build`, أو اختبارات `packages/sync-engine`، ولم تُفحص الثنائيات المترجمة (APK/EXE) ولا توقيع Windows Authenticode. تم التعويض بـ `osv-scanner` (على 10 Lockfiles) والمراجعة اليدوية العميقة.
  3. **SQLite `:memory:` مقابل PostgreSQL 18.7:** اختبارات PHPUnit المعزولة (18/18) أثبتت بدقة المسارات والصلاحيات ومنطق الأعمال، لكنها لا تحاكي التزامن متعدد الاتصالات الحقيقي على PostgreSQL (`SELECT ... FOR UPDATE`).
  4. **غياب DAST متصفح وتشغيل حي لـ Gotenberg وLLM:** لم يُشغَّل `agent-browser` (معطّل) ولا حاوية Gotenberg 8 الحية ولا اختبار Prompt Injection حي ضد مزود LLM/ElevenLabs.
  5. **أخذ العينات (Scope Sampling):** شاشات `apps/web` (144 `page.tsx`) والوحدات الثانوية في HR/ERP فُحصت عبر مسح شامل للـ Sinks/المسارات ومراجعة مستهدفة، ولم تُفحص اكتمالية الـ Audit Logging عبر جميع الـ 89 Controller سطرًا بسطر.

---

## 6. الضوابط الإيجابية والإنذارات الكاذبة المستبعدة (Verified Safe Highlights)

توثّق [`10-false-positives.md`](10-false-positives.md) جميع الـ **16** عنصرًا التي ثبتت سلامتها، ومن أبرز نقاط القوة الحقيقية في المشروع:
- **0 ثغرات SQL Injection** عبر جميع الـ **227** موضع `DB::raw`/`whereRaw`/`orderByRaw`.
- **0 أسرار مسرّبة** عبر تاريخ Git بالكامل (**363 التزامًا** — `12-secrets-audit.md`).
- **0 ثغرات XSS مؤكدة** في كامل `apps/web` (0 `dangerouslySetInnerHTML`، عزل `iframe sandbox=""` في `InvoiceTemplatesStudio`).
- **تصميم محكم** لـ `MobileStockAuditController` (توكنات 256-bit SHA-256 لمرة واحدة + `lockForUpdate` + عزل متجر)، و`WasenderWebhookController` (`hash_equals` Fail-Closed)، و`PlatformBackupCommand`/`BackupController` (بلا Command Injection أو Path Traversal)، و`MediaController::show` (صور Raster فقط + `realpath` + `nosniff`).
- **تطبيقات Flutter:** تخزين التوكنات في `FlutterSecureStorage`، التزام كامل بالتحقق من شهادات TLS (0 `badCertificateCallback`)، و**0 ثغرات** في جميع الـ 7 `pubspec.lock`.

---

## 7. ملخص بنود التحقق البيئي (`Needs Validation` — بدون Severity)

التفاصيل الكاملة وخطوات التحقق الآمنة للمالك موجودة في [`09-findings/needs-validation.md`](09-findings/needs-validation.md):
1. **`MO7I-NV-001`:** فحص إعدادات Nginx الحية على aaPanel (تجريد `X-Tenant-*`/`X-Forwarded-For`، حظر تنفيذ PHP ووضع `CSP: sandbox` على `/storage/*.svg`، وترويسات HSTS/CSP/XFO).
2. **`MO7I-NV-002`:** فحص `.env` الإنتاجي (`APP_DEBUG=false`, `MAIL_MAILER!=log`, `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=false`, اكتمال أسرار Webhooks) وحذف/تدوير حسابات الـ Seeder (`*@casher.app`).
3. **`MO7I-NV-003`:** عزل شبكات وخدمات الـ VPS الحية (ربط PG/Redis/Gotenberg بـ `127.0.0.1`، مصادقة وACLs لـ Redis المشترك، حظر خروج Gotenberg، تشفير وأذونات `0600` للنسخ الاحتياطية، وSSH).
4. **`MO7I-NV-004`:** فحص عزل `releases.muqtaren.com`، وتوقيع Windows Authenticode، وحماية فرع `main` و`environment: production` على GitHub.
5. **`MO7I-NV-005`:** اختبارات تزامن PostgreSQL 18.7 الحقيقية، و`tsc`/`eslint`/`flutter analyze`/`dart test`، واختبار Gotenberg 8 وDAST وRed-Teaming لـ Nova/Saqr على Staging قبل الإطلاق.

---

## 8. سجل الأدوات وخارطة الطريق وخطة إعادة الاختبار والـ Fix Prompts

- **سجل تنفيذ الأدوات والمهارات:** [`04-tool-inventory.md`](04-tool-inventory.md) · [`11-dependency-audit.md`](11-dependency-audit.md) · [`12-secrets-audit.md`](12-secrets-audit.md).
- **خارطة الطريق التنفيذية (5 مراحل):** [`13-remediation-roadmap.md`](13-remediation-roadmap.md) — تبدأ بالمرحلة 1 (إغلاق العزل والسوبر أدمن وMeta/Nova وGotenberg)، تليها المرحلة 2 (المالية والـ Offline Sync والفوترة)، ثم المرحلة 3 (بقية الـ High وبوابات `Needs Validation` للوصول إلى `GO`)، ثم المرحلتان 4 و5 (المتوسطة والمنخفضة والتحصين المعماري بـ RLS و`HttpOnly` Cookies).
- **خطة إعادة الاختبار والـ TDD:** [`14-retest-plan.md`](14-retest-plan.md).
- **الـ Fix Prompts المستقلة (36 + 4 + 5):** يتضمن كل Finding داخل ملفات `09-findings/{critical,high,medium,low,informational,needs-validation}.md` **Fix Prompt مستقلًا ومحدد النطاق** (يحدد الملفات المسموح لمسها والملفات الممنوع لمسها واختبار الـ TDD المطلوب) ليُنفَّذ كل منها على Branch منفصل **فقط بعد موافقتك الصريحة على البدء بالمرحلة 8 (Remediation)**.
