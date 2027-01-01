# 04 — جرد الأدوات والمهارات الأمنية ونتائج الفحص الآلي (Tool & Skill Inventory)

> **آخر تحديث:** 2026-12-31 (نهاية المرحلة السادسة — Independent Verification & Coverage Critic مكتملة)  
> **Run Profile:** `standard`  
> **الالتزام بالضوابط:** لم يتم تعديل أي ملف أو Lockfile داخل المستودع؛ جميع الأدوات ثُبتت في النطاق العام للنظام، وجميع المهارات ثُبتت في نطاق المستخدم (`~/.agents/skills/`). كما نُفّذت اختبارات PHPUnit المعزولة واستخراج المسارات التشغيلية على **نسخة مؤقتة معزولة تمامًا خارج المستودع** (على قاعدة بيانات SQLite `:memory:`) بعد موافقة المستخدم الصريحة، مع بقاء المستودع الأصلي Read-Only بالكامل.

---

## 1. الأدوات الأساسية والأمنية (المثبتة مسبقًا + المضافة في المرحلة 1) (`[measured]`)

| الأداة | الإصدار المقاس | المسار / المصدر | الدور في الفحص |
|---|---|---|---|
| `php` | `8.3.38 (cli)` | `/usr/bin/php` | تشغيل `php artisan route:list --json` واختبارات PHPUnit المعزولة خارج المستودع |
| `composer` | `2.5.5` | `/usr/bin/composer` | `composer audit --working-dir=apps/backend --locked --format=json` + تثبيت `vendor/` في النسخة المؤقتة المعزولة خارج المستودع فقط |
| `phpunit` | مثبت ضمن `vendor/` في النسخة المعزولة | نسخة معزولة خارج المستودع (`SQLite :memory:`) | إثبات تجريبي (`[measured]`) لـ **18 اختبارًا أمنيًا (92 Assertion)** تغطي العزل، الصلاحيات، المالية، المزامنة، Webhooks، والـ Sanitizer |
| `node` / `npm` / `npx` | `v22.23.5` / `10.9.9` | `/usr/local/bin/` | `npm audit`, اختبارات `apps/web` المستقلة (ملاحظة: `node_modules/` غير مثبت في الشجرة) |
| `python3` | `3.11.2` | `/usr/bin/python3` | سكربتات التحليل الساكن في `security-audit/scripts/` |
| `git` | `2.39.5` | `/usr/bin/git` | فحص تاريخ المستودع والملفات الحساسة |
| `ripgrep` (`rg`) | `13.0.0` | `/usr/bin/rg` (`apt`) | بحث سريع وتتبع `Source → Sink` |
| `jq` | `1.6` | `/usr/bin/jq` (`apt`) | معالجة تقارير JSON |
| `gitleaks` | `8.30.1` | `/usr/local/bin/gitleaks` (GitHub Release) | فحص الأسرار في الكود و363 التزامًا بـ `--redact` |
| `semgrep` | `1.190.0` | `/opt/semgrep-venv/bin/semgrep` (PyPI venv) | SAST محلي بـ `--metrics=off` |
| `osv-scanner` | `2.8.1` | `/usr/local/bin/osv-scanner` (GitHub Release) | SCA على جميع الـ 10 Lockfiles (PHP/npm/Dart) |
| `trivy` | `0.77.0` | `/usr/local/bin/trivy` (GitHub Release) | فحص تكوينات `deploy/` |
| `actionlint` | `1.7.12` | `/usr/local/bin/actionlint` (GitHub Release) | فحص صحة وأمان `.github/workflows/*.yml` |
| `zizmor` | `1.34.0` | `/usr/local/bin/zizmor` (GitHub Release) | تحليل أمني عميق لسير عمل GitHub Actions |

---

## 2. جرد المهارات المفعّلة والمضافة (`[measured]`)

- **مهارات المشروع (`.agents/skills/` — Read-Only):** `laravel-specialist`, `backend-patterns`, `next-best-practices`, `frontend-patterns`, `react-performance`.
- **مهارات النظام المفعّلة:** `security-audit`, `diagnosing-bugs`, `poteto-mode`, `ask-matt`, `code-review`, `blast-radius`, `tdd`, `to-tickets`, `handoff`, `find-skills` (`agent-browser` معطّل).
- **مهارات أمنية مضافة في `~/.agents/skills/` عبر `$find-skills` (بعد فحص `SKILL.md`):**
  1. `laravel-security` (`affaan-m/ecc@laravel-security`, 16.6K installs)
  2. `postgresql-code-review` (`github/awesome-copilot@postgresql-code-review`, 13.4K installs)
  3. `agent-owasp-compliance` (`github/awesome-copilot@agent-owasp-compliance`, 1.6K installs — OWASP Agentic Security Top 10 2026 `ASI01–ASI10`)

---

## 3. سجل تنفيذ الأدوات (المراحل 4–6) وملخص المخرجات (`[measured]`)

| الأداة / السكربت | الأمر المنفّذ | ملف الدليل (`security-audit/evidence/`) | النتيجة المقاسة |
|---|---|---|---|
| **`php artisan route:list` (Isolated Scratch)** | `php artisan route:list --json` (على نسخة معزولة خارج المستودع) | `routes-list.json` | **المصدر المرجعي التشغيلي:** استخراج **648 مسارًا فعليًا** (641 مسار API منها 41 بدون `Authenticate:sanctum`، و7 مسارات Web/Storage). صحّح خطأ المحلل الساكن في المرحلة 4 وأثبت أن `POST /api/sync/batch` و`GET /api/user` **محميان فعليًا بـ `Authenticate:sanctum`**، كما كشف مساري Laravel 13 `storage.local` (`GET`/`PUT storage/{path}`). |
| **`phpunit` (Isolated Scratch SQLite `:memory:`)** | `vendor/bin/phpunit tests/Feature/SecurityAuditVerificationTest.php` (نسخة معزولة خارج المستودع) | `phpunit-security-verification.log` | **18/18 اختبارًا ناجحًا، 92 Assertion، خلال 1582ms** — إثبات عملي مباشر لتجاوز العزل (`X-Tenant-Slug`/`X-Tenant-Custom-Domain`)، تسريب `passcode` في `warranties/check`، تفريغ `feedbacks`، تصعيد `billing`/`support` و`impersonation`، تزوير Paymob و`change-plan`، التلاعب المالي في POS/Treasury/Sync/Returns/Loyalty/Delivery، تجاوز `CustomHtmlSanitizer`، وقراءة ملفات Tenant آخر في `DocumentDataBuilder`. |
| **`gitleaks`** | `gitleaks detect --source . --no-banner --redact --report-format json` | `gitleaks.json` | فحص 363 التزامًا (42.87 MB): **10 مطابقات** ← جميعها **False Positives** بعد التحقق اليدوي (PEM template + synthetic PHPUnit test strings). انظر `12-secrets-audit.md`. |
| **`semgrep`** | `semgrep scan --config p/owasp-top-ten --config p/php --config p/typescript --config p/nextjs --config p/secrets --metrics=off --json apps/ packages/ deploy/` | `semgrep.json` | **3 نتائج:** 2x `laravel-unsafe-validator` في `OnboardingController.php:75,82` ← **False Positives** (`$tenant->id` رقمي من الخادم وليس مدخل مستخدم)، و1x `npm-missing-minimum-release-age` في `apps/backend/.npmrc:1` (Informational). |
| **`osv-scanner`** | `osv-scanner scan --lockfile=... (10 lockfiles) --format json` | `osv-scanner.json` | **160 مدخلًا إجماليًا** عبر `composer.lock` (53), `apps/web/package-lock.json` (64), `package-lock.json` (43)، و**0** عبر جميع ملفات `pubspec.lock` الـ 7. انظر `11-dependency-audit.md`. |
| **`composer audit`** | `composer audit --working-dir=apps/backend --locked --format=json` | `composer-audit.json` | **124 تنبيهًا عبر 18 حزمة** (أبرزها القابلة للوصول: `tecnickcom/tcpdf` Redirect SSRF، `symfony/http-foundation` ReDoS، `laravel/framework` DoS، `egulias/email-validator` SMTP CRLF). |
| **`npm audit`** | `npm audit --json` و`npm --prefix apps/web audit --json` | `npm-audit-{root,web}.json` | الجذر: 1 Critical (`next@16.2.7`), 2 High (`postcss`, `sharp`). `apps/web`: 1 Critical, 4 High, 2 Moderate. تم تقييم قابلية الوصول في `11-dependency-audit.md` (ثغرات Next.js الحرجة غير قابلة للوصول في الإعداد الحالي). |
| **`actionlint`** | `actionlint -format '{{json .}}' .github/workflows/*.yml` | `actionlint.json` | **0 أخطاء** صياغية/منطقية. |
| **`zizmor`** | `zizmor --format json .github/workflows/` | `zizmor.json` | **12 تنبيهًا** عبر الملفات الـ 3: 6x **High** (`unpinned-uses` — استخدام `@v4`/`@v2` بدون commit SHA)، 3x **Medium** (`excessive-permissions` — غياب `permissions:` المقيدة)، 3x **Medium** (`artipacked` — `persist-credentials` الافتراضي). |
| **`trivy config`** | `trivy config deploy/ --format json` | `trivy-config.json` | `Detected config files: 0` (لم يتعرف على `gotenberg-compose.yml` أو `nginx/*.conf` بالاسم غير القياسي؛ تم تعويضه بمراجعة يدوية كاملة في Tracks 4 & 6). |
| **`analyze_models_and_sinks.py`** | `python3 security-audit/scripts/analyze_models_and_sinks.py` | `static-models-analysis.json`, `static-sinks-analysis.json` | 132 Model (103 مع `BelongsToTenant`، 29 بدونها، **13 تحمل `tenant_id`/علاقة `tenant()` بدون `BelongsToTenant`**، 128 بـ `$guarded = []`)؛ **339** `withoutGlobalScopes`، **227** `DB::raw/whereRaw`، **60** `DB::table`، **3** `proc_open`/exec، **3** `{!!` (واحد حقيقي في Blade)، **30** outbound HTTP، **16** `ZipArchive`. |
| **`extract_routes_and_authz.py`** | `python3 security-audit/scripts/extract_routes_and_authz.py` | `routes-authz-matrix.json` | استخراج ساكن أولي لـ **598** تعريف مسار؛ استُبدل في المرحلتين 5–6 بمخرج `routes-list.json` التشغيلي (648 مسارًا) الذي يلتقط أيضًا الـ Middleware المعرّفة داخل الـ Controllers عبر `HasMiddleware`. |
| **`typecheck` / `lint` / `web test`** | أوامر الفحص المحلي للـ TS | `typecheck.log`, `web-lint.log`, `web-test.log`, `sync-test.log` | نجح 50 من 53 اختبارًا مستقلًا في `apps/web`، بينما تعذّر تشغيل 3 ملفات اختبار + `packages/sync-engine` + `tsc` + `eslint` لعدم وجود `node_modules/` في الشجرة (Read-Only). |

---

## 4. القيود التشغيلية النهائية (Limitations — `[measured]`)
1. **بيئة PHPUnit SQLite `:memory:` مقابل PostgreSQL 18.7:** اختبارات PHPUnit المعزولة (18/18) أثبتت بدقة سلوك الـ Routing والـ Middleware ومنطق الأعمال أحادي الخيط، لكنها لا تحاكي التزامن متعدد الاتصالات على PostgreSQL (`SELECT ... FOR UPDATE` contention) أو تشغيل `pg_dump` الفعلي.
2. **غياب `node_modules/` و`flutter`/`dart` SDK داخل بيئة الفحص:** لم يعمل `tsc`, `eslint`, `next build`, `packages/sync-engine` tests, `flutter analyze`, أو `dart test`؛ كما لم يُفحص ملف APK/EXE المترجم أو توقيع Windows Authenticode. تم التعويض بـ `osv-scanner` على جميع الـ 10 Lockfiles + مراجعة يدوية عميقة للكود.
3. **غياب ملفات الـ VPS الحية والاختبار الديناميكي الحي (DAST/Container/LLM):** ملفات Nginx الإنتاجية على aaPanel، قيم `.env` الإنتاجية، إعدادات PostgreSQL/Redis الحية، حاوية Gotenberg 8 التشغيلية، واختبار Prompt Injection الحي ضد نموذج LLM/ElevenLabs خارج نطاق المستودع → جرى توثيق كل عنصر منها في `09-findings/needs-validation.md` (بدون Severity).

