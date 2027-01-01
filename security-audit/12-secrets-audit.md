# 12 — تدقيق الأسرار وسجل Git (Secrets & Git History Audit)

> **المرحلة:** المرحلة الرابعة (Automated Review — Secrets & History)  
> **تاريخ الفحص:** 2026-12-31 (`[measured]`)  
> **النطاق:** كامل المستودع (بما في ذلك `reference/legacy-*` و`scripts/windows/`) + كامل سجل Git (**363 التزامًا / 42.87 MB**).  
> **الأدوات:** `gitleaks 8.30.1` (`--redact`)، `semgrep` (`p/secrets`)، فحص `git log --all --diff-filter=A`، وبحث `rg` مخصص لأنماط الأسرار وكلمات المرور المدمجة.  
> **سياسة الحجب:** جميع القيم الحساسة محجوبة بـ `<REDACTED>`.

---

## 1. ملخص النتائج (`[measured]`)

- **أسرار إنتاجية حقيقية مكشوفة في الكود أو سجل Git:** **0 (صفر)** `[measured]`.
- **ملفات حساسة تاريخية (`.env`, `scripts/windows/publish.env`, `*.pem`, `*.key`, `database.sqlite`):** **0 (صفر)** `[measured]` — لم يتم رفع أي منها إلى Git عبر تاريخ المستودع؛ الملفات الوحيدة المرفوعة هي قوالب `.env.example` و`scripts/windows/publish.env.example` (خالٍ من القيم السرية).
- **نتائج `gitleaks`:** **10 مطابقات** تم التحقق منها يدويًا واحدةً تلو الأخرى وثبت أنها **جميعًا False Positives** (مفصّلة أدناه).
- **نتائج `semgrep p/secrets`:** **0 مطابقات**.
- **تنبيه تشغيلي (`Needs Validation`):** وجود **بيانات دخول افتراضية مُبذَرة (Seeded Default Credentials)** موثّقة بنص واضح في `deploy/README.md:64-66` و`UserAndRoleSeeder.php` و`apps/web/src/app/(auth)/login/page.tsx` — يلزم التحقق من تغييرها وتعطيل `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` في بيئة الإنتاج.

---

## 2. تفريغ والتحقق اليدوي من نتائج `gitleaks` الـ 10 (`security-audit/evidence/gitleaks.json`)

| # | القاعدة | الملف والسطر | الالتزام (Commit) | التحقق اليدوي في الكود الفعلي `[measured]` | التصنيف |
|---|---|---|---|---|---|
| 1–2 | `private-key` | `apps/backend/app/Services/WebPushService.php:327` | `0c4aafb23f`, `79adc6d913` | دالة `ecPrivateKeyToPem(string $rawPriv32, string $rawPub65)` تُرجع ترويسة PEM النصية `"-----BEGIN EC PRIVATE KEY-----\n"` لتغليف مفتاح يُمرَّر ديناميكيًا في وقت التشغيل — **لا يوجد أي مفتاح مخزن في الكود**. | **False Positive** |
| 3–8 | `generic-api-key` | `apps/backend/tests/Feature/SaqrLiveVoiceTest.php:314,327,348` | `09d6c8ae69`, `ee489c87d4` | مفاتيح اختبار وهمية داخل PHPUnit (`AIzaSyUnsavedSecret999`, `sk-saved-encrypted-key-5555`, `xi-unsaved-secret-777`) تستخدم مع `Http::fake()` للتحقق من عدم تسريب المفاتيح في استجابة الـ API (`assertStringNotContainsString`). | **False Positive (Synthetic Test Fixture)** |
| 9 | `generic-api-key` | `apps/backend/tests/Feature/SuperAdminOpsTest.php:339` | `371f577b6f` | سطر سجل اختباري وهمي (`token=tok_plain_secret_888`) في اختبار `test_error_logs_viewer_parses_filters_and_redacts_all_secret_patterns` لإثبات عمل حجب الأسرار في عارض السجلات. | **False Positive (Synthetic Test Fixture)** |
| 10 | `generic-api-key` | `apps/backend/tests/Feature/SuperAdminBillingAndCmsTest.php:650` | `371f577b6f` | قيمة اختبارية وهمية (`whsec_live_secret_9876`) في اختبار `test_system_settings_groups_secret_encryption_masking_and_theme_isolation` للتحقق من التشفير في `SystemSetting` وحجبها في `AuditLog`. | **False Positive (Synthetic Test Fixture)** |

---

## 3. بيانات الدخول الافتراضية والإعدادات المكشوفة في الوثائق والكود (تتطلب تحققًا بيئيًا — `Needs Validation`)

| الموقع | المحتوى المرصود `[measured]` | التقييم الأمني |
|---|---|---|
| `deploy/README.md:64-66` و`apps/backend/database/seeders/UserAndRoleSeeder.php:47,60,74` | حسابات بذور الإطلاق الأول: `admin@casher.app` / `admin123456` (Super Admin)، `manager@casher.app` / `manager123456` (Store Manager)، `cashier@casher.app` / `cashier123456` (Cashier). | **Needs Validation (بدون Severity حاليًا):** إذا كانت هذه الحسابات لا تزال نشطة بكلمات المرور الافتراضية على خادم الإنتاج (`cashier.muqtaren.com`)، فإن ذلك يمثل اختراقًا فوريًا للسوبر أدمن. يجب على المالك التحقق من تدويرها أو تعطيلها في قاعدة بيانات الإنتاج. |
| `apps/web/src/app/(auth)/login/page.tsx:18,300-320` | أزرار تعبئة سريعة لبيانات الدخول الافتراضية (`admin123456`, `manager123456`, `cashier123456`) محكومة بـ `const DEMO_LOGIN_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true"`. (القيمة في `apps/web/.env.example:22` هي `false`). | **Needs Validation:** التحقق من أن `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` غير مضبوط على `true` في بيئة البناء الإنتاجية على الـ VPS؛ كما أن وجود كلمات المرور في كود الواجهة الأمامية يجعلها مرئية في الكود المصدري وإن لم تُعرض الأزرار. |
| `deploy/README.md:1,7,50` | توثيق عنوان IP خادم الإنتاج (`187.126.11.41`) واسم مستخدم النشر (`root`) ومسار التطبيق (`/www/wwwroot/cashier.mo7i.cloud`) داخل مستودع الكود. | **Informational / Defense-in-Depth:** ليس سرًا برمجيًا (الـ DNS عام)، لكنه يسهّل الاستطلاع إن كان المستودع متاحًا لأطراف إضافية. |

---

## 4. ملاحظات `.gitignore` المتعلقة بالأسرار (`[measured]`)
- في `.gitignore` الجذري (السطور 34–47)، قواعد تجاهل ملفات تخزين Laravel مكتوبة بالمسار القديم `backend/storage/*.key` بدلًا من `apps/backend/storage/*.key`.
- مجلد `security-audit/` غير مدرج في `.gitignore` (تذكير للمستخدم بعدم رفعه إلى Git).
- يُنصح في Track 6 أيضًا بفحص `apps/backend/.gitignore` والتأكد من أنه يحمي `storage/*.key` و`.env` و`storage/logs/*`.
