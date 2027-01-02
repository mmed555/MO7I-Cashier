# 11 — تدقيق الاعتماديات وسلسلة التوريد (Dependency & Supply Chain Audit)

> **المرحلة:** المرحلة الرابعة (Automated Review — SCA)  
> **تاريخ الفحص:** 2026-12-31 (`[measured]`)  
> **الأدوات المنفذة (Read-Only):**
> - `composer audit --working-dir=apps/backend --locked --format=json` (`security-audit/evidence/composer-audit.json`)
> - `npm audit --json` & `npm --prefix apps/web audit --json` (`security-audit/evidence/npm-audit-{root,web}.json`)
> - `osv-scanner scan` على جميع الـ **10 ملفات Lockfile** (`composer.lock`, `package-lock.json`, `apps/web/package-lock.json`, و7 ملفات `pubspec.lock`) (`security-audit/evidence/osv-scanner.json`)
>
> **مبدأ التقييم:** لا تُعامل أي ثغرة اعتمادية (CVE/GHSA) كخطر فعلي تلقائيًا إلا بعد تقييم **قابلية الوصول الفعلية (Reachability)** في تكوين `MO7I-Cashier`.

---

## 1. الملخص التنفيذي للنتائج (`[measured]`)

| النظام البيئي / ملف الـ Lockfile | الأداة | حزم متأثرة | إجمالي التنبيهات | تقييم قابلية الوصول الأولي |
|---|---|---:|---:|---|
| **PHP / Laravel (`apps/backend/composer.lock`)** | `composer audit --locked` | 18 | 124 تنبيهًا | توجد تنبيهات **قابلة للوصول مباشرة** (`tecnickcom/tcpdf`, `symfony/http-foundation`, `laravel/framework` DoS) وتنبيهات غير قابلة للوصول (`TokenGuard` غير مستخدم) |
| **PHP / Laravel (`apps/backend/composer.lock`)** | `osv-scanner` | 9 | 53 مدخلًا | يتقاطع مع `composer audit` (يُبرز `laravel/framework`, `symfony/*`, `guzzlehttp/*`, `league/commonmark`) |
| **Node / Next.js (`package-lock.json` الجذري)** | `npm audit` / `osv-scanner` | 3 (`npm`) / 7 (`osv`) | 1 Critical, 2 High (`npm`) / 43 (`osv`) | معظم ثغرات RCE الحرجة في `next@16.2.7` **غير قابلة للوصول في التكوين الحالي** (`unoptimized: true`, `--webpack`, Ubuntu Linux, لا Server Actions/use cache/next-og)، لكن توجد ثغرة **Rewrites SSRF** تتطلب مراجعة |
| **Node / Next.js (`apps/web/package-lock.json`)** | `npm audit` / `osv-scanner` | 7 (`npm`) / 16 (`osv`) | 1 Critical, 4 High, 2 Moderate (`npm`) / 64 (`osv`) | يحتوي على حزم تطوير/بناء قديمة مقارنة بالجذر (`brace-expansion`, `postcss`, `cross-spawn`, `zod`) |
| **Flutter / Dart (7 ملفات `pubspec.lock`)** | `osv-scanner` | **0** | **0** | لم تُسجل أي ثغرات معروفة في OSV-Scanner عبر جميع تطبيقات وحزم Flutter الـ 7 (`apps/desktop`, `apps/mobile`, `packages/muqtaren_{admin,api,print,sync,updates}`) |

---

## 2. تحليل قابلية الوصول للثغرات الحرجة والعالية (Reachability Triage — `[measured]`)

### أ. باك إند Laravel (`apps/backend/composer.lock`)

| الحزمة والإصدار المقفل | المعرّف (CVE / GHSA / PKSA) | الوصف الموجز | قابلية الوصول في `MO7I-Cashier` | القرار / المتابعة |
|---|---|---|---|---|
| `tecnickcom/tcpdf` `6.11.4` | `PKSA-2q83-1815-s24b` (`<7.0.0`) | **SSRF:** TCPDF يتبع تحويلات HTTP Redirects إلى مضيفين عشوائيين عند تحميل موارد بعيدة | **عالية المحتمل (Reachable عبر Fallback):** المشروع يستخدم `TcpdfPdfRenderer` كبديل تلقائي (`PDF_DRIVER=auto`, `PDF_FALLBACK_ENABLED=true`) لتصيير قوالب الفواتير HTML. | يُفحص مسار HTML→TCPDF بدقة في **Track 4 (`COV-14`)** لتحديد إمكانية استغلاله كـ SSRF فعلي. |
| `symfony/http-foundation` `v7.4.13` | `CVE-2026-108082` / `GHSA-r925-mgvr-h9cc` (CVSS `8.7`) | **ReDoS** في `HeaderUtils::split()` قابل للوصول عبر ترويسة `Cache-Control` في الطلب | **قابلة للوصول (Reachable):** جميع طلبات Laravel HTTP تمر عبر `symfony/http-foundation`. | توصية ترقية حتمية لـ `symfony/http-foundation`. |
| `laravel/framework` `v13.14.0` | `CVE-2026-142612` (`GHSA-8h64-cpq2-9h2g`) & `CVE-2026-142610` (`GHSA-c25c-x5r7-2v5m`) (CVSS `7.5`) | **DoS** عبر جسم JSON مُصاغ خصيصًا، واستنزاف موارد في التحقق الرقمي (`numeric`) بأسس متطرفة | **قابلة للوصول (Reachable):** جميع نقاط `/api/*` العامة والمصادق عليها تستقبل JSON وتطبق `numeric` validation. | توصية ترقية `laravel/framework`. |
| `laravel/framework` `v13.14.0` | `CVE-2026-114509` / `GHSA-f9x3-7vq9-cph6` (CVSS `9.2`) | تجاوز مصادقة `TokenGuard` عبر بيانات غير نصية | **غير قابلة للوصول `[measured]`:** ملف `apps/backend/config/auth.php:38-47` يعرّف حارسَي `web` (`session`) و`sanctum` (`sanctum`) فقط ولا يستخدم `token` driver. | تُخفض أولويتها لكون المسار غير مفعل، مع التوصية بالترقية ضمن تحديث Laravel. |
| `symfony/routing` `v7.4.13` | `CVE-2026-118516`, `CVE-2026-133754`, `CVE-2026-149621` | Host placeholder matching / RedirectController / UrlGenerator host confusion | **منخفضة / غير مستخدمة مباشرة `[inferred]`:** المشروع لا يستخدم Symfony `RedirectController` أو Laravel `Route::domain(...)` placeholders (يستخدم `IdentifyTenant` Middleware بدلًا منه). | الترقية مع حزمة Symfony. |
| `egulias/email-validator` `4.0.4` | `PKSA-q5t3-8g8c-p7t9` (`GHSA-gqww-hx7q-rvqm`), `PKSA-drj8-zmg7-q2hs` (`<=4.0.5`) | **SMTP Command Injection** عبر CRLF غير مطوي في عناوين بريد معينة + DoS | **متوسطة (مشروطة بالبريد الإنتاجي):** Laravel يستخدمها في قاعدة `email` validation وإرسال البريد (`PasswordReset`, إشعارات). بيئة التطوير `MAIL_MAILER=log`؛ بيئة الإنتاج `Needs Validation`. | الترقية إلى `>=4.0.6`. |
| `guzzlehttp/guzzle` `7.11.0` | 15 تنبيهًا (منها `CVE-2026-156108`, `CVE-2026-145603`) | سلوكيات Redirect / Header / URI في عميل HTTP | **قابلة للوصول (متوسطة):** Laravel `Http::` client يستخدم Guzzle للطلبات الصادرة (`MediaController::importFromUrl`, `OpenAiCompatibleClient`, `WhatsApp`, `Saqr`). | يُفحص تفاعلها مع `RemoteUrlSecurityGuard` في **Track 4 & Track 5**. |
| `league/commonmark` `2.8.2` | 17 تنبيهًا | ثغرات Parser/DoS في Markdown | **منخفضة:** تُستخدم داخليًا فقط إذا كان المشروع يعالج Markdown في قوالب البريد. | الترقية ضمن `composer update`. |
| `laravel/pint` (dev only) | `PKSA-dsy9-9bhh-pkx6` | كتابة ملفات خارج المشروع في أداة التنسيق | **غير قابلة للوصول في الإنتاج:** حزمة `require-dev` فقط لا تُثبت مع `--no-dev` في `deploy.sh:60`. | الترقية محليًا للتطوير فقط. |

### ب. واجهة Next.js (`package-lock.json` و`apps/web/package-lock.json`)

| الحزمة والإصدار المقفل | المعرّف (CVE / GHSA) | الوصف الموجز | قابلية الوصول في `MO7I-Cashier` | القرار / المتابعة |
|---|---|---|---|---|
| `next` `16.2.7` | `CVE-2026-64645` / `GHSA-p9j2-gv94-2wf4` (CVSS `8.3`) | **SSRF في `rewrites`** عبر اسم مضيف وجهة يتحكم فيه المهاجم | **تحتاج تحققًا في Track 6:** `apps/web/next.config.ts:12-23` يعرّف `rewrites` لـ `/api/:path*` و`/storage/:path*` نحو `${backendOrigin}/api/:path*` (في الإنتاج يعترض Nginx هذه المسارات قبل Next.js، لكن يجب التحقق من حالات التعرض المباشر أو مسارات `:path*`). | فحص دقيق في **Track 6** + ترقية `next` إلى أحدث إصدار مصحح (`>16.4.4`). |
| `next` `16.2.7` | `GHSA-2464-fhr4-w9xw`, `GHSA-2xp9-vwfh-vxw4`, `CVE-2026-94483` (`GHSA-cjq9-62q9-8jv4`) (CVSS `8.3–9.5`) | RCE / SSRF في Image Optimization API (`/_next/image`) | **مُخففة بالتكوين `[measured]`:** ملف `apps/web/next.config.ts:9-11` يضبط `images: { unoptimized: true }` مما يعطل مسار تحسين الصور (يُتحقق في Track 6 عدم وجود مسار بديل). | الترقية موصى بها كإغلاق جذري. |
| `next` `16.2.7` | `CVE-2026-64642` (`GHSA-6gpp-xcg3-4w24`) (CVSS `8.3`) | Middleware Bypass مع **Turbopack** + single locale | **غير قابلة للوصول `[measured]`:** البناء الإنتاجي يستخدم `next build --webpack` (`apps/web/package.json:7`, `deploy/README.md:42`) ولا يستخدم Turbopack ولا i18n locale routing. | الترقية ضمن تحديث `next`. |
| `next` `16.2.7` | `CVE-2026-75604` (Windows RCE)، `GHSA-673q-mjm6-r5xr` (`use cache`)، `GHSA-vcvr-r3jv-pc5j` (`next/og`)، `CVE-2026-64641`/`94482` (`Server Actions`) | RCE / DoS على ميزات محددة | **غير قابلة للوصول `[measured]`:** خادم الإنتاج Ubuntu 26.04 Linux؛ والبحث بـ `rg` أثبت **عدم وجود** `'use server'` أو `'use cache'` أو `next/og`/`ImageResponse` في كامل `apps/web/src/`. | الترقية موصى بها للنظافة الأمنية ومنع الانكشاف المستقبلي. |
| `sharp` `0.34.5` | `CVE-2026-114111`, `CVE-2026-114112`, `CVE-2026-114113` (CVSS `8.9`) | ثغرات `libvips` / `libheif` / `librsvg` | **مُخففة حاليًا:** مرتبطة بـ Next.js Image Optimization المعطّل (`unoptimized: true`). | الترقية مع `next`. |
| `postcss` `8.4.31` / `8.5.15`, `cross-spawn` `7.0.6`, `js-yaml`, `minimatch`, `zod` `4.4.3` | عدة CVEs (`CVSS 6.2–9.2`) | Build-time / CLI / Transitive (`eslint`, `tailwindcss`) | **منخفضة في وقت التشغيل (Build/Dev Tooling):** لا تعالج مدخلات مستخدم غير موثوقة في وقت تشغيل Next.js (باستثناء التحقق إن كانت `zod` تُستخدم في runtime). | مزامنة وتحديث `package-lock.json` وحذف التكرار القديم في `apps/web/package-lock.json` (تُنفذ فقط في المرحلة 8 بعد الموافقة). |

---

## 3. ملاحظة حوكمة Lockfiles (`[measured]`)
- يوجد ملفان `package-lock.json` منفصلان (في الجذر وداخل `apps/web/`) يحويان إصدارات متفاوتة من نفس الحزم التبعية (`postcss 8.4.31` مقابل `8.5.15`، `js-yaml 4.3.2` مقابل `4.2.0`). في npm workspaces يُفضل الاعتماد على Lockfile موحد في الجذر لتجنب انجراف الإصدارات الأمنية.
- التوصية بالترقية تبقى **معلّقة للمرحلة 8** (ممنوع تعديل أي Lockfile أثناء الفحص).
