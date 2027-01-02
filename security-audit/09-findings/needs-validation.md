# 09 — الفرضيات التي تحتاج تحققًا بيئيًا (Needs Validation — بدون Severity)

> **قاعدة `$security-audit` الإلزامية:** جميع البنود هنا تعتمد على إعدادات أو موارد بيئية **خارج المستودع** (الـ VPS الإنتاجي، aaPanel Nginx، ملفات `.env` الحية، Cloudflare، أو اختبارات تزامن حية على PostgreSQL 18.7). لذلك **لا يُمنح أي بند منها درجة `Severity` ولا `CVSS`**، ولكن **يجب إغلاقها جميعًا** قبل منح حكم `GO` للإطلاق الإنتاجي.

---

## MO7I-NV-001

```text
Finding ID: MO7I-NV-001
Title: Live VPS aaPanel Nginx Reverse Proxy Configurations (X-Tenant-* Stripping, Security Headers, /storage/* SVG & PHP Execution Blocking)
Status: Needs Validation
Severity:
Evidence Label: [inferred]
CVSS 4.0:
CWE: CWE-16 (Configuration) / CWE-434 / CWE-693
OWASP Category: OWASP A05:2021 (Security Misconfiguration)

Affected Component: Infra (Live VPS Nginx / Cloudflare Edge — Out of Repo)
Affected File: /www/server/nginx/conf/mo7i_cashier_api_proxy.conf, /www/server/panel/vhost/nginx/{internal_mo7i_cashier_api,cashier.muqtaren.com,demo.muqtaren.com,wildcard.muqtaren.com,node_cashier.muqtaren.com}.conf (referenced in deploy/README.md:22-23)
Affected Line: Out-of-Repo (Live VPS)
Affected Function / Class: Nginx reverse proxy & static file location blocks
Affected Endpoint / Route: All public domains (*.muqtaren.com, custom domains, /api/*, /storage/*)
Lower-Trust Principal (Attacker Role): External Internet user / Malicious Tenant Admin
Crossed Trust Boundary: TB-01 & TB-09 (Internet -> Nginx -> Laravel / Next.js / Public Storage)
Affected Principal / Tenant: All platform tenants & visitors

Plain Arabic Explanation:
ملفات إعدادات Nginx الحية على خادم الإنتاج (aaPanel) غير موجودة داخل مستودع Git. وبالتالي لا يمكن الجزم من الكود وحده بما إذا كان Nginx يقوم بتجريد ترويسات `X-Tenant-*` و`X-Forwarded-For` المزوّرة، أو يفرض HSTS وCSP وX-Frame-Options، أو يمنع تنفيذ ملفات PHP وملفات SVG التفاعلية من داخل مجلد `/storage/*`، أو كيف يتعامل مع تعارض مسار `/storage/*` مع مسار Laravel 13 الجديد `storage.local`.

Where & Why:
الملفات المشار إليها في `deploy/README.md:22-23` تُدار مباشرة على خادم aaPanel خارج المستودع.

Evidence:
`deploy/README.md:22-23` يشير إلى المسارات الخارجية المذكورة؛ `apps/backend/config/filesystems.php:36` يفعّل `storage.local`؛ و`MO7I-SEC-021` أظهر خطر فتح ملفات `.svg` مباشرة من `/storage/*` إذا لم يفرض Nginx `Content-Security-Policy: sandbox` و`X-Content-Type-Options: nosniff`.

Source -> Sink:
External HTTP Request -> Live VPS Nginx -> (Unverified header filtering / static storage serving).

Existing Protections Checked:
تم فحص كل ما داخل `deploy/` في المستودع (`gotenberg-compose.yml`, `ecosystem.config.cjs`, `deploy.sh`, `README.md`).

Attack Scenario (Safe / Bounded):
إذا سمح Nginx بتنفيذ `.php` داخل `/storage/*` أو قدّم `.svg` كـ `image/svg+xml` دون `CSP: sandbox` أو مرّر `X-Forwarded-For` غير موثوق (ما يسمح بتجاوز `throttle`), تتضاعف مخاطر ثغرات التطبيق.

Blast Radius & Business Impact:
يؤثر مباشرة على فعالية Rate Limiting، ومنع Stored XSS في ملفات الثيمات/الوسائط، وحماية الخادم.

Fix:
تنفيذ فحص آمن (Read-Only) على الـ VPS الحي من قِبل المالك للتحقق من:
1. تجريد ترويسات `X-Tenant-ID`, `X-Tenant-Slug`, `X-Tenant-Custom-Domain` غير المصرح بها أو ضمان عدم الاعتماد عليها بعد إصلاح `MO7I-SEC-001`، وضبط `TrustProxies` بدقة على IP البروكسي/Cloudflare فقط.
2. وجود `location ^~ /storage/` يمنع تنفيذ PHP (`location ~* \.php$ { return 403; }`) ويضيف `X-Content-Type-Options: nosniff` و`Content-Security-Policy: sandbox` لملفات `.svg`.
3. وجود ترويسات `Strict-Transport-Security`, `X-Frame-Options`, `Referrer-Policy` وشهادات TLS سارية، وإضافة نسخة مرجعية (Sanitized Template) من إعدادات Nginx إلى `deploy/nginx/` داخل المستودع لمراجعتها مستقبلاً.

Retest & Regression Test:
مراجعة مخرجات `nginx -T` على الـ VPS والتحقق من استجابة `curl -I` لملف `.svg` تحت `/storage/` وترويسات الأمان على الصفحة الرئيسية.

Priority: Immediate (Pre-GO Gate)

Fix Prompt:
(Owner VPS Verification Checklist — Do not run against live VPS without explicit ops authorization):
1. Export sanitized Nginx vhost configs (`mo7i_cashier_api_proxy.conf`, `internal_mo7i_cashier_api.conf`, `wildcard.muqtaren.com.conf`, `cashier.muqtaren.com.conf`).
2. Verify `/storage/` explicitly blocks `.php` execution and enforces `X-Content-Type-Options: nosniff` + `Content-Security-Policy: sandbox` on `.svg`.
3. Verify `X-Forwarded-For` / `CF-Connecting-IP` trust boundaries align with Laravel `TrustProxies` and `throttle` middleware.
```

---

## MO7I-NV-002

```text
Finding ID: MO7I-NV-002
Title: Live Production .env Security Flags, Webhook Secrets, Demo Login Flag, and Seeded Default Account Rotation
Status: Needs Validation
Severity:
Evidence Label: [inferred]
CVSS 4.0:
CWE: CWE-489 / CWE-798 / CWE-200
OWASP Category: OWASP A05:2021 / OWASP A07:2021

Affected Component: Backend & Web Production Environment (Out of Repo)
Affected File: Production `apps/backend/.env`, `apps/web/.env.local`, Live PostgreSQL `users` table
Affected Line: Out-of-Repo (Live Environment)
Affected Function / Class: Production environment configuration & live DB user accounts
Affected Endpoint / Route: Login, Password Reset, Billing Webhooks, Demo Login UI
Lower-Trust Principal (Attacker Role): External Internet attacker
Crossed Trust Boundary: TB-01 & TB-03 (Public Internet -> Prod Auth & Billing Webhooks)
Affected Principal / Tenant: Production platform & all tenants

Plain Arabic Explanation:
ملفات `.env` الإنتاجية وقاعدة البيانات الحية خارج المستودع (بشكل صحيح أمنيًا). ولكن بسبب رصد آليات حساسة في الكود تعتمد على متغيرات البيئة — مثل تفعيل أزرار الدخول التجريبي عبر `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` (`apps/web/src/app/(auth)/login/page.tsx:18, 290-328`)، وسقوط Stripe/Paymob للوضع المفتوح عند فراغ السر خارج الإنتاج، وتسجيل رابط إعادة تعيين كلمة المرور عند `MAIL_MAILER=log`، ووجود حسابات افتراضية في `UserAndRoleSeeder` (`admin@casher.app`/`admin123456`, `manager@casher.app`, `cashier@casher.app`) — يجب على المالك التحقق المباشر من القيم الإنتاجية الحية.

Where & Why:
الاعتماد على قيم بيئية غير قابلة للقراءة من المستودع.

Evidence:
- `apps/backend/database/seeders/UserAndRoleSeeder.php` (كلمات مرور افتراضية معروفة).
- `apps/web/src/app/(auth)/login/page.tsx:18, 290-328` (متغير `NEXT_PUBLIC_ENABLE_DEMO_LOGIN`).
- `apps/backend/app/Http/Controllers/Api/BillingWebhookController.php:290-292, 341-343` (Fail-Open عند فراغ السر غير الإنتاجي).
- `apps/backend/app/Http/Controllers/Api/PasswordResetController.php:50-53` (تسجيل `reset_url` عند `MAIL_MAILER=log`).

Source -> Sink:
Production `.env` / Live DB -> Runtime security posture.

Existing Protections Checked:
ملفات `.env` غير ملتزَمة في Git (تم التحقق في `12-secrets-audit.md` — 0 أسرار حقيقية في 363 التزامًا).

Attack Scenario (Safe / Bounded):
لو بقيت حسابات الـ Seeder بكلمات المرور الافتراضية في قاعدة الإنتاج أو كان `APP_DEBUG=true` أو `STRIPE_WEBHOOK_SECRET` فارغًا، فسيؤدي ذلك إلى اختراق فوري.

Blast Radius & Business Impact:
اختراق كامل لحسابات الإنتاج أو تزوير فواتير الدفع.

Fix:
قائمة تحقق إلزامية ينفذها المالك على خادم الإنتاج:
1. التأكد من: `APP_ENV=production`, `APP_DEBUG=false`, `LOG_LEVEL=warning` (أو `error`), `MAIL_MAILER != log`, و`NEXT_PUBLIC_ENABLE_DEMO_LOGIN=false` (إلا على `demo.muqtaren.com` المعزول فقط).
2. التأكد من تعيين قيم قوية وغير فارغة لـ `STRIPE_WEBHOOK_SECRET`, `PAYMOB_HMAC_SECRET`, `META_APP_SECRET`, `WASENDER_WEBHOOK_SECRET`, و`APP_KEY`.
3. التحقق في قاعدة بيانات الإنتاج من حذف أو تعطيل أو تدوير كلمات مرور جميع حسابات الـ Seeder (`*@casher.app`) وتفعيل `enforce_super_admin_2fa = true`.

Retest & Regression Test:
فحص قائمة مفاتيح `.env` (دون طباعة القيم السرية) والاستعلام عن وجود حسابات `*@casher.app` في قاعدة الإنتاج.

Priority: Immediate (Pre-GO Gate)

Fix Prompt:
(Owner Production Environment Verification Checklist):
Verify on the live production server that: `APP_ENV=production`, `APP_DEBUG=false`, `MAIL_MAILER` is SMTP/SES (not `log`), `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` is unset/false on production domains, all Stripe/Paymob/Meta/Wasender webhook secrets are populated, `enforce_super_admin_2fa` is enabled, and no seeded default accounts (`admin@casher.app`, `manager@casher.app`, `cashier@casher.app`) remain active with default passwords.
```

---

## MO7I-NV-003

```text
Finding ID: MO7I-NV-003
Title: Live VPS Service & Network Isolation (PostgreSQL 18.7, Shared Redis 7.2, Gotenberg Egress Firewall, SSH Root Access, and Backup Encryption/Permissions)
Status: Needs Validation
Severity:
Evidence Label: [inferred]
CVSS 4.0:
CWE: CWE-284 / CWE-311 / CWE-668
OWASP Category: OWASP A05:2021

Affected Component: Infra (Live VPS Host — Out of Repo)
Affected File: `/etc/postgresql/18/main/pg_hba.conf`, `/etc/redis/redis.conf`, `/etc/ssh/sshd_config`, `/etc/cron.d/mo7i-cashier-scheduler`, firewall (`ufw`/`iptables`), backup directory
Affected Line: Out-of-Repo (Live VPS)
Affected Function / Class: OS network bindings, service ACLs, backup storage permissions
Affected Endpoint / Route: `127.0.0.1:5432` (PG), `127.0.0.1:6379` (Redis), `127.0.0.1:3001` (Gotenberg), SSH port
Lower-Trust Principal (Attacker Role): Co-hosted compromised aaPanel site or external network scanner
Crossed Trust Boundary: TB-02 & TB-12 (VPS Shared Infrastructure)
Affected Principal / Tenant: All tenants' PostgreSQL data, Redis queues/cache, and SQL backups

Plain Arabic Explanation:
يشير التوثيق (`deploy/README.md`) إلى وجود PostgreSQL 18.7 وRedis 7.2 مشترك مع مواقع aaPanel أخرى على نفس الـ VPS. ونظرًا لعدم إمكانية فحص إعدادات نظام التشغيل الحية من المستودع، يلزم التحقق من أن PostgreSQL وRedis مرتبطان بـ `127.0.0.1` فقط، وأن Redis محمي بكلمة مرور قوية وACLs تفصل DB 2/3 الخاصة بـ MO7I-Cashier عن بقية مواقع aaPanel، وأن حاوية Gotenberg ممنوعة من الوصول للإنترنت وواجهة الـ Host عبر جدار النار، وأن نسخ `pg_dump` الاحتياطية مشفرة ومحمية بأذونات ملفات ضيقة (`0600`)، وأن دخول SSH لـ `root` مقيّد بمفتاح فقط أو مستبدل بمستخدم `deploy`.

Where & Why:
جميع إعدادات الشبكة والنظام الحي تقع خارج مستودع الكود.

Evidence:
`deploy/README.md` (يذكر Redis مشترك على DB 2/3 ومواقع aaPanel أخرى و`root` deploy)، و`deploy/gotenberg-compose.yml` (بلا شبكة `internal: true`).

Source -> Sink:
Co-hosted VPS site / Gotenberg container -> Shared Redis / PG / Backup files (unverified live isolation).

Existing Protections Checked:
`deploy/gotenberg-compose.yml` يربط منفذ 3001 على `127.0.0.1` فقط.

Attack Scenario (Safe / Bounded):
إذا كان Redis المشترك بلا `requirepass`/ACL، يمكن لموقع آخر على نفس الـ VPS قراءة جلسات أو حقن مهام في طوابير `mo7i-cashier-queue`.

Blast Radius & Business Impact:
اختراق جانبي (Lateral Movement) من موقع مجاور على نفس الـ VPS إلى قاعدة بيانات أو طوابير MO7I-Cashier.

Fix:
التحقق على الـ VPS الحي من:
1. `ss -tulpn`: عدم استماع PostgreSQL (5432) أو Redis (6379) أو Gotenberg (3001) أو Next.js (3000) على `0.0.0.0` أو `::`.
2. تفعيل `requirepass` + Redis ACLs مخصصة لـ `mo7i-cashier` (أو تشغيل نسخة Redis مستقلة للمشروع).
3. تشفير النسخ الاحتياطية في راحة التخزين (at-rest) وضبط صلاحياتها `0600` لمستخدم مخصص، وتقييد `PermitRootLogin no` في SSH بعد إنشاء مستخدم `deploy`.

Retest & Regression Test:
مراجعة مخرجات `ss -tulpn` وإعدادات `redis.conf` و`pg_hba.conf` و`ufw status` وأذونات مجلد النسخ الاحتياطي.

Priority: Immediate (Pre-GO Gate)

Fix Prompt:
(Owner Live VPS Hardening Verification):
Verify `ss -tulpn` shows PG/Redis/Gotenberg/Next.js bound strictly to loopback, Redis requires authentication with isolated ACLs (or dedicated instance), Docker Gotenberg container has egress blocked, backup files are `0600` and encrypted, and SSH root password login is disabled.
```

---

## MO7I-NV-004

```text
Finding ID: MO7I-NV-004
Title: Live releases.muqtaren.com CDN Isolation, Windows Authenticode Signing Pipeline & GitHub Repository Branch Protection
Status: Needs Validation
Severity:
Evidence Label: [inferred]
CVSS 4.0:
CWE: CWE-494 / CWE-345
OWASP Category: OWASP A08:2021

Affected Component: Infra / Release Pipeline (Out of Repo)
Affected File: `scripts/windows/build-and-publish.ps1`, `scripts/windows/muqtaren-cashier.iss`, GitHub Repo Settings, `releases.muqtaren.com` hosting
Affected Line: Out-of-Repo (Live CDN & GitHub Settings)
Affected Function / Class: Desktop release distribution & GitHub branch protection
Affected Endpoint / Route: `https://releases.muqtaren.com/*`, GitHub `main` branch
Lower-Trust Principal (Attacker Role): Compromised developer account or VPS attacker
Crossed Trust Boundary: TB-12 (Release Distribution & Source Integrity)
Affected Principal / Tenant: All desktop/mobile POS installations

Plain Arabic Explanation:
تعتمد سلامة تحديثات تطبيقات سطح المكتب والهاتف وسلامة النشر التلقائي على إعدادات خارج المستودع: (1) كيفية استضافة وحماية نطاق `releases.muqtaren.com` وهل ما يزال على نفس الـ VPS أم معزولاً على CDN/R2، (2) هل تُوقَّع حزم Windows التنفيذية والمثبّتات بشهادة Authenticode صالحة عند النشر الفعلي، و(3) هل فرع `main` في GitHub محمي بـ Branch Protection ومراجعة إلزامية (PR Reviews) ومفاتيح نشر مفصولة بـ GitHub Environments.

Where & Why:
إعدادات GitHub Repository وتوقيع الثنائيات واستضافة CDN غير مرئية من ملفات الكود المحلية.

Evidence:
`deploy/README.md:51`، `scripts/windows/muqtaren-cashier.iss` (`PrivilegesRequired=admin`)، وغياب `flutter`/`dart` SDK وفحص الثنائيات المترجمة.

Source -> Sink:
GitHub `main` push / `releases.muqtaren.com` origin -> Automatic production deploy & desktop client updates.

Existing Protections Checked:
تم فحص 363 التزامًا بـ `gitleaks` (0 أسرار مسربة) و7 ملفات `pubspec.lock` بـ `osv-scanner` (0 ثغرات).

Attack Scenario (Safe / Bounded):
دفع مباشر (`git push main`) بدون مراجعة يؤدي إلى نشر فوري للإنتاج عبر `deploy.yml`.

Blast Radius & Business Impact:
اختراق سلسلة التوريد لبيئة الإنتاج أو لمثبّتات الكاشير على Windows/Android.

Fix:
التحقق من تفعيل GitHub Branch Protection على `main` (منع force-push، اشتراط مراجعة PR ونجاح CI)، وتفعيل `environment: production` بموافقين، وفحص عزل استضافة `releases.muqtaren.com` وتوقيع المثبّتات.

Retest & Regression Test:
مراجعة إعدادات GitHub Branches/Environments والتحقق من توقيع Authenticode على آخر إصدار منشور لـ Windows.

Priority: High (Pre-GO Gate)

Fix Prompt:
(Owner GitHub & Release Pipeline Verification):
Confirm GitHub branch protection rules on `main`, require approvals on `environment: production`, verify whether `releases.muqtaren.com` is isolated from the main app VPS, and verify code signing on published Windows/Android release artifacts.
```

---

## MO7I-NV-005

```text
Finding ID: MO7I-NV-005
Title: Multi-Connection PostgreSQL 18.7 Concurrency Stress Testing, Live Browser DAST, and Live LLM/ElevenLabs Adversarial Testing
Status: Needs Validation
Severity:
Evidence Label: [inferred]
CVSS 4.0:
CWE: CWE-362 / CWE-79 / OWASP LLM01
OWASP Category: OWASP API6:2023 / OWASP LLM01:2025

Affected Component: Full-Stack Staging Environment (PostgreSQL 18.7, Gotenberg 8, Next.js 16, Flutter, Nova AI, Saqr Voice)
Affected File: N/A (Dynamic Staging Test Suite)
Affected Line: N/A
Affected Function / Class: Concurrent DB locking, live Chromium/Gotenberg rendering, live browser DOM/CSP, live LLM tool calling
Affected Endpoint / Route: Financial mutations, PDF preview, Storefront/Admin UI, Nova/Saqr AI endpoints
Lower-Trust Principal (Attacker Role): Concurrent clients / External browser / Adversarial prompt sender
Crossed Trust Boundary: TB-07, TB-08, TB-11, TB-12
Affected Principal / Tenant: Staging verification prior to production GO

Plain Arabic Explanation:
أُنجزت اختبارات PHPUnit المعزولة (18/18) بنجاح على SQLite `:memory:` خارج المستودع، لكنها — بحكم بيئة الفحص القرائية — لم تختبر: (1) التزامن متعدد الاتصالات الحقيقي على PostgreSQL 18.7 (للتأكد من عمل `SELECT ... FOR UPDATE` تحت الضغط في المبيعات والخزينة والمحافظ والمرتجعات)، (2) تشغيل حاوية Gotenberg 8 الفعلية واختبار عزل الشبكة، (3) اختبار متصفح حي (DAST/CSP/CORS)، (4) اختبارات `tsc`/`eslint`/`packages/sync-engine` و`flutter analyze`/`dart test`، و(5) اختبار Prompt Injection حي ضد مزود LLM/ElevenLabs بعد فصل الأدوات في `MO7I-SEC-009`.

Where & Why:
قيود البيئة المحلية (عدم وجود `node_modules/` أو Flutter SDK أو PostgreSQL/Docker حي في بيئة المراجعة، وتعطيل `agent-browser`).

Evidence:
موثّق بالكامل في `security-audit/04-tool-inventory.md` و`security-audit/08-coverage-matrix.md`.

Source -> Sink:
Staging verification gate before production launch.

Existing Protections Checked:
جميع هذه المسارات فُحصت بالكود العميق وأُثبتت الثغرات التصميمية والمنطقية فيها، وتبقى الحاجة لاختبار الضغط الديناميكي بعد الإصلاح في بيئة Staging مطابقة للإنتاج.

Attack Scenario (Safe / Bounded):
سباق تزامن (Race Condition) تحت حمل عالٍ في PostgreSQL أو تفاعل غير متوقع في المتصفح/Gotenberg لا يظهر في SQLite أحادي الخيط.

Blast Radius & Business Impact:
يضمن عدم وجود ثغرات تزامن أو تراجع وظيفي بعد تطبيق إصلاحات المرحلتين 1 و2.

Fix:
بعد تطبيق الإصلاحات على Staging مطابق للإنتاج: تشغيل اختبارات تزامن متوازية على PostgreSQL 18.7، تشغيل `npm run typecheck && npm run lint && npm test` و`flutter analyze && dart test`، فحص حاوية Gotenberg المحصّنة، وتنفيذ اختبار DAST وRed-Teaming لـ Nova/Saqr.

Retest & Regression Test:
راجع خطة إعادة الاختبار المفصلة في `security-audit/14-retest-plan.md`.

Priority: High (Pre-GO Gate)

Fix Prompt:
(Staging Pre-Launch Validation Gate):
After completing Phases 1–3 of `13-remediation-roadmap.md`, run on an isolated PostgreSQL 18.7 + Gotenberg 8 staging environment: (1) full PHPUnit suite + concurrent race tests, (2) `tsc`, `eslint`, `packages/sync-engine` tests, `flutter analyze`, `dart test`, (3) Gotenberg egress block probe, and (4) live Nova/Saqr prompt-injection verification confirming zero internal tool execution from external channels.
```
