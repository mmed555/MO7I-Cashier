# 06 — خريطة سطح الهجوم الكاملة وتقسيم المسارات الستة (Full Attack Surface & Track Scope)

> **المرحلة:** المرحلة الثالثة (مكتملة `[measured]`)  
> **تاريخ التحديث:** 2026-12-31 (`main` @ `90753df`)  
> **الإجمالي المقاس `[measured]`:** **598** تعريف Route في `apps/backend/routes/*.php` (595 API + 3 Web)، **144** صفحة `page.tsx` (و**0** `route.ts`) في `apps/web/src/app/`، **206** ملف Dart في Flutter، **132** Model، **89** Controller، **74** Service، **4** Queue Jobs، **7** Cron Commands، **3** ملفات CI/CD، و**10** ملفات Lockfile.

---

## 1. سطح الهجوم في الباك إند (`apps/backend` — 595 API + 3 Web Route `[measured]`)

### أ. توزيع ملفات المسارات وطبقات التفويض

| الملف | عدد المسارات المستخرجة | الحماية الخارجية |
|---|---:|---|
| `apps/backend/routes/api.php` | 503 (متضمنة التفرعات) | `IdentifyTenant` (global API prepend) + تدرج: 38 Unauth، 85 `auth:sanctum` فقط، 148 `store_manager`، 232 `can_action:*` |
| `apps/backend/routes/super_admin.php` (+ 8 ملفات `super_admin_*.php`) | 92 | `auth:sanctum` + `super_admin` (**66** عام بدون تقييد دور، **26** مقيد بـ `owner` / `owner,billing` / `owner,support`) |
| `apps/backend/routes/web.php` | 3 | `web` (`/`, `/login`, `/register` redirects إلى `FRONTEND_URL`) |
| `apps/backend/routes/console.php` | 7 مهام مجدولة | CLI / Cron (`www`) — تعمل بدون `TenantScope` التلقائي (`TenantScope.php:31`) |

### ب. جرد النقاط الخطرة الساكنة في الباك إند (`security-audit/evidence/static-sinks-analysis.json` `[measured]`)

| نوع الـ Sink | العدد المقاس | أعلى الملفات تركّزًا (أولوية الفحص في المرحلة 5) |
|---|---:|---|
| **`withoutGlobalScopes()` / `withoutGlobalScope()`** | **339** | `ProductFamilyService` (27), `EnsureTenantDefaultsService` (22), `MobileStockAuditController` (18), `SuperAdmin/WhatsAppController` (16), `DamagedGoodsController` (15), `WhatsAppAutomationService` (15), `ProductController` (13), `ProductBarcodeService` (13), `ThemeMarketplaceService` (12), `TreasuryService` (12) |
| **`DB::raw` / `whereRaw` / `orderByRaw` / `selectRaw`** | **227** | `WarehouseController` (35), `DamagedGoodsController` (27), `ReportEngineController` (15), `SalesController` (14), `ProductController` (12), `InventoryBarcodeService` (11), `StockTransferController` (10), `TreasuryController` (10) |
| **`DB::table(...)`** (يتجاوز `TenantScope` بالكامل!) | **60** | `WarehouseController` (10), `ProductFamilyService` (9), `BrandController` (7), `OperationalAlertService` (7), `PasswordResetController` (4), `QueueManagementController` (4), `DocumentSequenceService` (3) |
| **Outbound HTTP (`Http::` / `curl_exec` / `file_get_contents`)** | **30** | `MediaController`, `ProductImageSearchService`, `OpenAiCompatibleClient`, `Saqr*Service`, `WasenderProvider`, `MetaCloudProvider`, `GotenbergPdfRenderer`, `CustomDomainController` |
| **`ZipArchive`** | **16** | `StorefrontThemePackageValidator`, `StorefrontThemePackageZipper`, `ThemeMarketplaceService` |
| **`Storage::disk('public')`** | **9** | `MediaController` (5), `CatalogMediaService` (2), `ProductController` (1), `DocumentDataBuilder` (1) |
| **`proc_open` / Shell Execution** | **1** (PHP فعلي) | `apps/backend/app/Services/Printing/Renderers/ChromiumPdfRenderer.php:53` (+ فحص `BackupController` / `PlatformBackupCommand` لـ `pg_dump` عبر `Symfony Process` أو `exec`) |
| **Unescaped Blade `{!! ... !!}`** | **1** (Blade فعلي) | `apps/backend/resources/views/printing/document.blade.php:269` (`{!! $customCss ?? '' !!}`) |
| **`bypass_tenant_scope`** | **1** | `apps/backend/app/Models/Scopes/TenantScope.php:26` |
| **`unserialize` / `eval`** | **0** | غير مستخدمة `[measured]` |

---

## 2. سطح الهجوم في الواجهة الأمامية (`apps/web` — 144 صفحة `page.tsx`, 0 `route.ts` `[measured]`)

| المنطقة | عدد الصفحات | نقاط التدقيق الأمنية |
|---|---:|---|
| **المتجر العام `(storefront)` + `/` + `/store`** | 19 | Stored XSS من بيانات المنتج/CMS/الثيم المخصص، وتوجيه النطاقات الفرعية و`?tenant=` |
| **المصادقة والتأهيل (`(auth)`, `register`, `forgot-password`, `reset-password`, `onboarding`)** | 5 | Open Redirect (`?next=`)، بيانات الدخول الافتراضية (`NEXT_PUBLIC_ENABLE_DEMO_LOGIN`)، وتخزين التوكن في `localStorage`/`document.cookie` |
| **لوحة التاجر والـ POS (`/admin/*`)** | 100 | 12 صفحة منتجات، 11 تقارير، 9 مخزون، 7 مبيعات، 7 موظفين، 6 عملاء، 6 واتساب، 5 إعدادات، 4 محاسبة، 4 مشتريات، 4 صيانة، 4 خزينة، 3 توصيل، 3 موردين، 2 ثيمات، POS، KDS، Nova، قوالب، إشعارات — فحص تطابق RBAC وXSS (ملاحظة: `dangerouslySetInnerHTML = 0`، و1 `el.innerHTML = ""` في `QrCodeDisplay.tsx:32`) |
| **لوحة السوبر أدمن (`/super-admin/*`)** | 16 | حماية الواجهة، عزل أدوار المنصة، عدم تسريب مفاتيح في `NEXT_PUBLIC_*` أو Props |
| **واجهات متخصصة (`/delivery/driver`, `/m/audit`, `/track/[ticketNumber]`)** | 3 | عزل السائق، أمان توكن QR للجرد الميداني، وعدم كشف بيانات حساسة في صفحة تتبع الصيانة |
| **ملاحظة Rewrites (`next.config.ts`)** | 2 قواعد | `/api/:path*` و`/storage/:path*` → `${backendOrigin}/...` (يُقيَّم أمام `CVE-2026-64645` في Track 6) |

---

## 3. سطح الهجوم في عملاء Flutter والحزم المشتركة (`206` ملف Dart `[measured]`)

- **التطبيقات:** `apps/desktop` (7 ملفات Dart، Windows/macOS/Linux) و`apps/mobile` (6 ملفات Dart، Android/iOS).
- **الحزم المشتركة (`packages/muqtaren_*` — 193 ملف Dart):**
  - `muqtaren_api`: عميل Sanctum (`flutter_secure_storage`, `X-Tenant-ID`, `https://cashier.muqtaren.com/api`).
  - `muqtaren_sync` (+ مرجع `packages/sync-engine`): قاعدة Drift SQLite محلية وطابور مزامنة إلى `POST /api/sync/batch`.
  - `muqtaren_print`: طباعة حرارية ESC/POS وفتح درج النقود عبر TCP `:9100` وUSB Raw Port (Windows/POSIX).
  - `muqtaren_updates`: اكتشاف وتنزيل التحديثات من `releases.muqtaren.com` (`manifest.dart`, `discovery.dart`).
  - `muqtaren_admin` و`muqtaren_pos`: الشاشات المشتركة للتاجر ونقطة البيع.
- **نصوص البناء والنشر:** `scripts/windows/build-and-publish.ps1`, `muqtaren-cashier.iss`, `publish.env.example`.

---

## 4. سطح البنية التحتية وCI/CD (`deploy/`, `.github/workflows/`)

- **GitHub Actions (3 ملفات — 12 تنبيهًا من `zizmor` `[measured]`):**
  - `deploy.yml`: نشر آلي بصلاحية `root` عبر SSH/rsync، استخدام `actions/checkout@v4` بدون SHA pinning، `ssh-keyscan` ديناميكي دون تثبيت بصمة، وغياب `permissions:`.
  - `backend.yml` و`monorepo.yml`: استخدام `@v4`/`@v2` بدون SHA pinning، غياب `permissions:` المقيدة، و`persist-credentials` الافتراضي.
- **VPS & Docker (`deploy/`):**
  - `deploy/gotenberg-compose.yml`: مربوط بـ `127.0.0.1:3001` فقط، لكنه **لا يمرر** `--chromium-deny-list` أو `--chromium-disable-javascript` أو `--chromium-allow-list`.
  - `deploy/deploy.sh`, `deploy/ecosystem.config.cjs`, `deploy/nginx/mo7i_cashier_maintenance.conf`, `deploy/setup-maintenance-page.sh`.

---

## 5. خريطة المسارات الستة للمرحلة الخامسة (Phase 5 Execution Map)

| المسار | الوحدات المغطاة | أهم الأهداف الناتجة عن المرحلتين 3 و4 |
|---|---|---|
| **Track 1** | `COV-01`–`COV-04` | `IdentifyTenant.php:109-123` (`X-Tenant-Slug`/`X-Tenant-Custom-Domain`)، الـ 13 Model بلا `BelongsToTenant`، أعلى الملفات بـ `withoutGlobalScopes()` و`DB::table()`، والـ 4 Queue Jobs + 7 Cron Commands |
| **Track 2** | `COV-05`–`COV-07` | `AuthController`, `SignupController`, `PasswordResetController`, `OtpDispatcher`, `EmployeeController::verifyPin`, `SupervisorOverride`, `rbac-test/*`, والـ 66 مسار `super_admin` غير المقيدة بـ `owner` + `ImpersonationController` |
| **Track 3** | `COV-08`–`COV-11` | `SyncController::batch` (بلا `auth:sanctum` على الـ Route!)، `MobileStockAuditController`، `SalesController` (`voidInvoice`, `voidReturn`، الخصومات، المرتجعات)، `TreasuryController`, `DigitalWalletController`, `CouponController`, `LoyaltyPointController` |
| **Track 4** | `COV-12`–`COV-15` | `InvoiceTemplateController`/`PrintController` + `CustomHtmlSanitizer` + `document.blade.php:269` + `Gotenberg/Chromium/Tcpdf` (`PKSA-2q83-1815-s24b`)، `MediaController` + `RemoteUrlSecurityGuard`، `ThemeMarketplaceController` + `ZipArchive` + `ThemeSvgSanitizer`، Webhooks (Stripe/Paymob/Meta/Wasender)، و`DB::raw/whereRaw` في `ReportEngineController`/`WarehouseController` |
| **Track 5** | `COV-16`–`COV-17` | `NovaAiController` (`/nova/voice-command` بلا `store_manager`), `NovaToolRegistry`, `NovaProviderResolver` (BYOK `base_url` SSRF), `SaqrVoiceController` (`/saqr/voice/*` بلا `store_manager`), `SaqrVoiceToolService`, `SaqrSettingsTestController` (OWASP LLM & ASI01–ASI10) |
| **Track 6** | `COV-18`–`COV-21` | `apps/web` (`api.ts`, `middleware.ts`, `next.config.ts`, Storefront/Inbox/CMS XSS)، `apps/{desktop,mobile}` + `packages/muqtaren_{updates,print,sync}`، `BackupController`/`ErrorLogController`/`QueueManagementController`/`SystemSettingController`، و`.github/workflows/*` + `deploy/*` |
