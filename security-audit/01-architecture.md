# 01 — المعمارية الفعلية للنظام (Verified Architecture Overview)

> **تاريخ التحقق:** 2026-12-31  
> **المرجع الأساسي:** الكود الفعلي في الفرع `main` (التزام `90753df`) مقارنةً مع `README.md`, `AGENTS.md`, `docs/SPEC-SAAS-MULTI-PLATFORM.md`, `deploy/README.md`.

---

## 1. نظرة عامة على النظام (Product & Monorepo Topology)

**MUQTAREN Cashier (`MO7I-Cashier`)** هو منصة **Multi-Tenant Cloud POS + ERP + E-Commerce Storefront + Super-Admin SaaS** تدار ضمن Monorepo (`Turborepo` + `npm workspaces` + Laravel + Flutter):

| المكون | المسار | الحجم المقاس `[measured]` | التقنية الفعلية في الكود `[measured]` | الوظيفة |
|---|---|---|---|---|
| **Backend SaaS Core** | `apps/backend` | 133 Model، 89 Controller، 74 Service، 4 Jobs، 0 Policies، 103 Migrations، 64 PHPUnit test، 589 Route definition | **Laravel `^13.8`**، **Sanctum `^4.5`**، **PHP `^8.3`** (الإنتاج PHP-FPM 8.4)، **PostgreSQL 18** (SQLite للاختبار)، **Redis 7** (`phpredis`)، **TCPDF `^6.11`** + **Gotenberg 8** + Chromium | نواة الـ API وعزل الـ Tenants، البيع POS، الخزينة والمحاسبة، المخزون، HR/Payroll، المتجر العام، WhatsApp، Nova AI، Saqr Voice، السوبر أدمن، المزامنة Offline |
| **Web Frontend** | `apps/web` | 144 صفحة `page.tsx`، **0** ملف `route.ts`، `src/middleware.ts` | **Next.js `16.2.7`** (App Router, `--webpack`)، **React `19.2.4`**، **Tailwind CSS 4**، Radix UI، Framer Motion، `@rive-app/react-canvas`، `@zxing/browser` | المتجر الإلكتروني `(storefront)`، لوحة التاجر والـ POS (`/admin/*`)، السوبر أدمن (`/super-admin/*`)، السائق (`/delivery/driver`)، الجرد الميداني (`/m/audit`)، تتبع الصيانة (`/track/[ticketNumber]`) |
| **Flutter Desktop Client** | `apps/desktop` | 7 ملفات Dart في `lib/` (`v0.1.1+2`) | **Flutter / Dart `^3.14.0`**، `flutter_secure_storage ^9.2.4`، `sqlite3_flutter_libs ^0.5.28`، `http ^1.2.2` | تطبيق سطح مكتب (Windows/macOS/Linux) للتجار والـ POS، عمل Offline-First وطباعة حرارية ESC/POS وفتح الدرج |
| **Flutter Mobile Client** | `apps/mobile` | 6 ملفات Dart في `lib/` (`v0.1.4+5`) | **Flutter / Dart `^3.14.0`**، `flutter_secure_storage ^9.2.4`، `sqlite3_flutter_libs ^0.5.28`، `http ^1.2.2` | تطبيق جوال (Android/iOS) للتجار والـ POS بواجهة مشتركة |
| **Shared Flutter Packages** | `packages/muqtaren_{admin,api,pos,print,sync,updates}` | 193 ملف Dart إجمالًا | Dart packages (Drift SQLite، عميل Sanctum API، ESC/POS USB/TCP، محرك المزامنة، اكتشاف التحديثات عبر CDN) | المنطق والشاشات المشتركة لعملاء Flutter |
| **Shared TS Packages** | `packages/shared-types`, `packages/sync-engine` | TypeScript packages | TypeScript `^5` | أنواع DTOs المشتركة ومرجع طابور المزامنة Offline |
| **Deployment & CI/CD** | `deploy/`, `.github/workflows/` | `deploy.sh`, `ecosystem.config.cjs`, `gotenberg-compose.yml`, `nginx/`, 3 workflows | aaPanel VPS (Ubuntu 26.04)، Nginx + PHP-FPM 8.4 (`127.0.0.1:8101`)، PM2 (`mo7i-cashier-web` على `:3100` و`mo7i-cashier-queue` كمستخدم `www`)، Gotenberg Docker (`127.0.0.1:3001`)، Cron Scheduler | النشر الآلي عبر SSH/rsync من GitHub Actions على `main` والـ CI للباك إند والمونوريبو |
| **Legacy References** | `reference/legacy-{tauri-desktop,expo-mobile}` | مراجع قديمة غير مشحونة | Tauri/Rust + Expo (متوقفة؛ `[measured]` لا يوجد أي استيراد برمجي منها داخل `apps/` أو `packages/` سوى تعليقات مرجعية لـ `printer.rs`) | خارج النطاق التنفيذي الأساسي (تُفحص فقط للأسرار المكشوفة) |

---

## 2. طوبولوجيا التشغيل الإنتاجي (Production Topology — ADR 0031)

```mermaid
flowchart TB
    Internet[Internet Clients<br/>Browsers / Storefront / Flutter Desktop & Mobile / External Webhooks]
    Nginx[Public Nginx Reverse Proxy + TLS<br/>cashier.muqtaren.com & *.muqtaren.com & Custom Domains]

    subgraph VPS["aaPanel VPS (187.126.11.41 — Internal Loopback 127.0.0.1)"]
        NextJS["Next.js 16 SSR/App Router<br/>PM2: mo7i-cashier-web<br/>127.0.0.1:3100"]
        ApiNginx["Internal Nginx + PHP-FPM 8.4 (www)<br/>Laravel 13 API & /storage/*<br/>127.0.0.1:8101"]
        Queue["Laravel Queue Worker (www)<br/>PM2: mo7i-cashier-queue"]
        Cron["System Cron (/etc/cron.d)<br/>artisan schedule:run (1m, www)"]
        Gotenberg["Gotenberg 8 Docker Container<br/>Chromium HTML-to-PDF<br/>127.0.0.1:3001 -> :3000"]
        PG["PostgreSQL 18.7<br/>127.0.0.1:5432 (db: mo7i_cashier)"]
        Redis["Shared VPS Redis 7.2<br/>127.0.0.1:6379<br/>Prefix: mo7i_cashier_ | DB 2 & 3"]
    end

    ExtServices["External APIs<br/>Stripe / Paymob / Wasender / Meta Cloud<br/>Nova AI (OpenAI-compat/BYOK) / ElevenLabs / Web Push"]

    Internet -->|HTTPS| Nginx
    Nginx -->|"/api/* & /storage/*<br/>(BYPASSES Next.js!)"| ApiNginx
    Nginx -->|"All SSR/Web Pages"| NextJS
    NextJS -->|"SSR internal fetches<br/>BACKEND_ORIGIN=127.0.0.1:8101"| ApiNginx
    ApiNginx --> PG
    ApiNginx --> Redis
    ApiNginx --> Gotenberg
    ApiNginx --> ExtServices
    Queue --> PG
    Queue --> Redis
    Queue --> ExtServices
    Cron --> PG
    Cron --> Redis
```

**خصائص معمارية حرجة أمنيًا (`[measured]`):**
1. **تجاوز Next.js للـ API:** Nginx يوجّه `/api/*` و`/storage/*` مباشرة إلى Laravel (`127.0.0.1:8101`) دون المرور بـ `apps/web/src/middleware.ts` (`deploy/README.md` و`AGENTS.md`). لذلك فإن `apps/web/src/middleware.ts` **ليس حاجز أمان للـ API** وإنما طبقة توجيه SSR فقط.
2. **نموذج Multi-Tenancy تطبيقي بالكامل:** يتم عزل البيانات عبر `IdentifyTenant` Middleware (مضاف بـ `prepend` على مجموعة `api` في `apps/backend/bootstrap/app.php`) مع `BelongsToTenant` Trait و`TenantScope` Global Scope.
3. **غياب Laravel Policies:** لا توجد أي Policy classes في `apps/backend/app/Policies/` (0 ملفات)؛ التحكم بالصلاحيات يعتمد على 4 Middlewares فقط (`IdentifyTenant`, `EnsureStoreManager`, `ActionPermissionMiddleware`, `EnsureSuperAdmin`) إضافة إلى التحقق اليدوي داخل الـ Controllers.
4. **Redis مشترك على الـ VPS:** بيئة الإنتاج تشترك في نفس خادم Redis مع مواقع aaPanel أخرى وتعتمد على العزل المنطقي (`REDIS_PREFIX=mo7i_cashier_`, `REDIS_DB=2`, `REDIS_CACHE_DB=3`).

---

## 3. الفروقات المكتشفة بين التوثيق والكود الفعلي (Docs vs. Code Drift — `[measured]`)

| البند | ما ورد في التوثيق (`SPEC-SAAS-MULTI-PLATFORM.md` / `README.md`) | الواقع الفعلي المقاس في الكود `[measured]` | الأثر الأمني للتحقق في المراحل اللاحقة |
|---|---|---|---|
| **PostgreSQL Row-Level Security (RLS)** | تنص `SPEC-SAAS-MULTI-PLATFORM.md:31` على: *"Global Eloquent scope (`TenantScope`) and Postgres Row-Level Security (RLS) enforce isolation."* | **غير مطبّق في أي Migration:** البحث بـ `rg -in "ROW LEVEL SECURITY\|CREATE POLICY\|ENABLE ROW LEVEL" apps/backend/database/` أعاد **0 نتائج**. | لا يوجد خط دفاع ثانٍ على مستوى قاعدة البيانات؛ أي تجاوز لـ `TenantScope` أو `DB::table()` أو استعلام خام يؤدي مباشرة لتسرب Cross-Tenant. |
| **تخزين التوكن على الويب** | تنص `SPEC-SAAS-MULTI-PLATFORM.md:33` على: *"HttpOnly cookies on web"*. | في `apps/web/src/lib/api.ts:116,136-138` يُخزَّن التوكن في **`localStorage` (`casher_token`)** و**Cookie غير `HttpOnly` عبر `document.cookie`** (بدون `Secure` صريح في السطر). | أي ثغرة XSS في الواجهة تسرق توكن Sanctum مباشرة، وتسمح بتزوير `casher_role` في الكوكي لتجاوز توجيه `middleware.ts`. |
| **إصدار Laravel ومنصات العميل** | `SPEC-SAAS-MULTI-PLATFORM.md` ما زالت تشير إلى Laravel 11 + Tauri + Expo. | الكود الفعلي: **Laravel 13.8** + **Flutter Desktop/Mobile** (`ADR 0025/0028`)؛ وTauri/Expo نُقلت إلى `reference/legacy-*`. | لا أثر سلبي مباشر لكن يجب استهداف قواعد Laravel 13 وFlutter في الفحص بدلًا من Tauri/Expo. |
| **إعدادات CORS في Laravel** | غير مذكور صراحةً في التوثيق. | الملف `apps/backend/config/cors.php` **غير موجود** (يعتمد على الإعداد الافتراضي لإطار Laravel 13). | يحتاج تدقيقًا في Track 6 للتحقق من `allowed_origins` و`supports_credentials` مع النطاقات المخصصة والفرعية. |
| **`.gitignore` الجذري** | يحمي `backend/storage/*` و`scripts/windows/publish.env`. | المسار في `.gitignore` الجذري هو `backend/storage/*` (اسم المجلد القديم قبل النقل إلى `apps/backend/`)، كما أن `security-audit/` غير مدرج في `.gitignore`. | يجب مراجعة `apps/backend/.gitignore` والتحقق في المرحلة 4 (`gitleaks`) من عدم تسرب أي ملفات تخزين أو مفاتيح في سجل Git. |
| **صلاحية انتهاء توكنات Sanctum** | غير محدد بوضوح في الـ Spec. | `apps/backend/config/sanctum.php:53` يضبط `'expiration' => null`. | التوكنات لا تنتهي تلقائيًا على مستوى Sanctum ما لم تُضبط `expires_at` صراحة عند الإصدار — سيُفحص في Track 2. |
