# 07 — مصفوفة الصلاحيات وعزل البيانات (Authorization & Multi-Tenant Isolation Matrix)

> **المرحلة:** المرحلة الثالثة (Attack Surface & Authorization Matrix)  
> **تاريخ الاستخراج:** 2026-12-31 (`[measured]` عبر تحليل ساكن كامل لملفات `apps/backend/routes/*.php`, `apps/backend/app/Models/*.php`, و`apps/backend/app/Http/Middleware/*.php`)  
> **المصدر الآلي:** `security-audit/evidence/routes-authz-matrix.json` و`security-audit/evidence/static-models-analysis.json`

---

## 1. ملخص توزيع مسارات الـ API حسب طبقة الحماية (`[measured]`)

| طبقة الحماية (Route-Level Middleware) | العدد الفعلي | النسبة | مستوى الأولوية في الفحص العميق |
|---|---:|---:|---|
| **1. عامة بدون `auth:sanctum`** (Public / Auth / Webhooks / Sync / Mobile-Audit) | **38** | 6.4% | **قصوى** (تحقق من المصادقة الداخلية في `sync/batch` و`mobile-audit`، ومنع تسريب البيانات) |
| **2. `auth:sanctum` فقط** (بدون `store_manager` أو `can_action:*`) | **85** | 14.3% | **قصوى** (فحص تصعيد الصلاحيات الأفقي والرأسي من كاشير/عميل/سائق داخل كل Controller) |
| **3. `auth:sanctum` + `store_manager` فقط** (بدون `can_action:*`) | **148** | 24.9% | **عالية** (التحقق من منع الكاشير/السائق وتحديد ما إذا كانت وظائف حساسة تحتاج صلاحية أدق) |
| **4. `auth:sanctum` + `can_action:*`** (ومعظمها + `store_manager`) | **232** | 39.0% | **متوسطة-عالية** (فحص ثغرات `ActionPermissionMiddleware` والاستثناء الانتقالي و`SupervisorOverride`) |
| **5. `auth:sanctum` + `super_admin` عام** (بدون تقييد `platform_role`) | **66** | 11.1% | **قصوى** (فحص قدرة `support`/`billing` على الوصول لـ Backups/Impersonate/KillSwitch/Settings) |
| **6. `auth:sanctum` + `super_admin:<role>`** (`owner` / `owner,billing` / `owner,support`) | **26** | 4.4% | **متوسطة** (التحقق من `User::hasPlatformRole` ومنع التلاعب بالدور) |
| **إجمالي تعريفات مسارات API (`routes/api.php` + `routes/super_admin*.php`)** | **595** | **100%** | (+ 3 مسارات `web.php` = **598** تعريفًا إجمالًا) |

> **ملاحظة تقنية `[measured]`:** عدد الـ `Route::apiResource` محسوب كتعريف واحد في الجدول أعلاه؛ فعليًا كل `apiResource` يولّد حتى 5 مسارات HTTP (`index`, `store`, `show`, `update`, `destroy`). كما يوجد **0** ملف `Policy` في `apps/backend/app/Policies/` — لذا تعتمد الصلاحيات كليًا على الـ 4 Middlewares والمنطق الداخلي للـ Controllers.

---

## 2. مصفوفة الصلاحيات حسب الدور (Principal × Capability Matrix)

الرموز: `ALLOW` = مسموح بالـ Middleware، `COND` = مشروط بـ `can_action:*` أو تحقق داخل Controller، `DENY` = مرفوض بالـ Middleware، `REVIEW` = يحتاج تحققًا عميقًا داخل الـ Controller في المرحلة 5.

| المجال / مجموعة المسارات | `P0` زائر | `P2` عميل | `P3` سائق | `P4` كاشير | `P5` مدير متجر | `P6` دعم/فوترة منصة | `P7` مالك منصة | ملاحظة أمنية مقاسة |
|---|---|---|---|---|---|---|---|---|
| **المتجر العام والكتالوج للقراءة** (`GET /products*`, `public/*`, `theme/*`) | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | فحص عدم كشف `cost_price` أو بيانات متجر آخر |
| **تتبع صيانة/ضمان وفاتورة عامة** (`/maintenance-tickets/track/*`, `/warranties/check`, `/public/invoices/{token}.pdf`) | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | مستثناة من `TenantScope` (ما عدا الفاتورة عبر Token) |
| **المزامنة Offline** (`POST /api/sync/batch`) | `REVIEW` | `REVIEW` | `REVIEW` | `REVIEW` | `REVIEW` | `REVIEW` | `ALLOW` | **بلا `auth:sanctum` على الـ Route!** (Track 3) |
| **الجرد الميداني QR** (`/api/mobile-audit/*`) | `COND` (QR) | `COND` | `COND` | `COND` | `COND` | `COND` | `COND` | بلا `auth:sanctum` ومستثناة من `TenantScope` (Track 3) |
| **الـ Webhooks** (`/webhooks/{stripe,paymob,wasender,meta}`) | `COND` (Sig) | `COND` | `COND` | `COND` | `COND` | `COND` | `COND` | مستثناة من `TenantScope` — تعتمد كليًا على التحقق من التوقيع (Track 4) |
| **المبيعات وإلغاء الفواتير** (`POST /sales/invoices`, `.../void`, `returns/{id}/void`) | `DENY` | `REVIEW` | `REVIEW` | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | `void` و`returns/void` بلا `can_action:*` على الـ Route! |
| **المرتجعات** (`POST /sales/returns`) | `DENY` | `DENY` | `DENY` | `COND` | `ALLOW` | `ALLOW` | `ALLOW` | محمية بـ `can_action:sales_process_return` |
| **العملاء والتحصيل** (`POST/PUT /customers/*`, `.../collect`) | `DENY` | `REVIEW` | `REVIEW` | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | `auth:sanctum` فقط على CRUD والتحصيل؛ التحليلات فقط عليها `store_manager` |
| **الخزينة والدرج والعد الأعمى** (`/treasury/drawer/*`, `shifts/close-reconciliation`) | `DENY` | `REVIEW` | `REVIEW` | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | `auth:sanctum` فقط؛ باقي الخزينة عليها `store_manager` + `can_action:treasury_manage` |
| **الكوبونات ونقاط الولاء والخدمات الرقمية** (`/coupons/redeem`, `/loyalty/{earn,redeem}`, `/digital-services/transactions/execute`) | `DENY` | `REVIEW` | `REVIEW` | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | `auth:sanctum` فقط! (Track 3) |
| **تطبيق السائق** (`GET/POST /delivery/driver/orders*`) | `DENY` | `REVIEW` | `ALLOW` | `REVIEW` | `ALLOW` | `ALLOW` | `ALLOW` | `auth:sanctum` فقط — فحص تحقق ملكية الطلب للسائق |
| **معاينة وطباعة PDF** (`/invoice-templates/preview-{html,pdf}`, `/print/*`) | `DENY` | `REVIEW` | `REVIEW` | `ALLOW` | `ALLOW` | `ALLOW` | `ALLOW` | `auth:sanctum` فقط — سطح SSRF متاح لأي حساب مصادق! (Track 4) |
| **المحاسبة، المخزون، المشتريات، الموردون، التقارير** | `DENY` | `DENY` | `DENY` | `DENY` | `COND` | `ALLOW` | `ALLOW` | محمية بـ `store_manager` و/أو `can_action:*` |
| **الموارد البشرية والرواتب والأدوار** (`/employees/*`, `/payroll/*`, `/rbac/*`) | `DENY` | `DENY` | `DENY` | `DENY` | `COND` | `ALLOW` | `ALLOW` | باستثناء `employees/verify-pin` و`supervisor-override` (`auth:sanctum` فقط) |
| **مسارات الاختبار `rbac-test/*` (8 مسارات)** | `DENY` | `COND` | `COND` | `COND` | `COND` | `ALLOW` | `ALLOW` | **مسجلة في الإنتاج بدون حارس بيئة** (`routes/api.php:520-544`) |
| **الثيمات ورفع الوسائط** (`/media/{upload,import-from-url}`, `/storefront-themes/*`) | `DENY` | `DENY` | `DENY` | `DENY` | `COND` | `ALLOW` | `ALLOW` | محمية بـ `store_manager` (+ `can_action:storefront.themes` للثيمات) |
| **Nova AI وSaqr Voice** (`/nova/*`, `/saqr/voice/*`) | `DENY` | `REVIEW` | `REVIEW` | `REVIEW` | `ALLOW` | `ALLOW` | `ALLOW` | `/nova/voice-command` وجميع `/saqr/voice/*` محمية بـ `auth:sanctum` فقط! |
| **السوبر أدمن: الموظفون، واتساب المنصة، تعديل الجولات** | `DENY` | `DENY` | `DENY` | `DENY` | `DENY` | `DENY` | `ALLOW` | محمية بـ `super_admin:owner` |
| **السوبر أدمن: الفواتير المنصية** (`/super-admin/invoices*`) | `DENY` | `DENY` | `DENY` | `DENY` | `DENY` | `COND` (`billing`) | `ALLOW` | محمية بـ `super_admin:owner,billing` |
| **السوبر أدمن: النسخ الاحتياطي، الانتحال، KillSwitch، السجلات، الإعدادات، الطوابير، الشركات، المسارات القديمة** | `DENY` | `DENY` | `DENY` | `DENY` | `DENY` | **`ALLOW` (REVIEW!)** | `ALLOW` | **66 مسارًا تكتفي بـ `super_admin` عام دون `super_admin:owner`!** (Tracks 2 & 6) |

---

## 3. قائمة المسارات الحساسة ذات الأولوية القصوى للتدقيق في المرحلة 5 (`[measured]`)

### أ. المسارات غير المحمية بـ `auth:sanctum` على مستوى الـ Route (38 مسارًا)
1. **تتطلب تحققًا فوريًا للمصادقة الداخلية:**
   - `POST /api/sync/batch` (`routes/api.php:151`) → `SyncController@batch`
   - `GET/POST /api/mobile-audit/{preview,claim,session,lookup,items,submit}` (`routes/api.php:353-363`) → `MobileStockAuditController` (مع `throttle`)
2. **Webhooks خارجية (5 مسارات):**
   - `POST /api/webhooks/stripe`, `POST /api/webhooks/paymob` (`BillingWebhookController`)
   - `POST /api/webhooks/wasender/{sessionId}` (`WasenderWebhookController`)
   - `GET/POST /api/webhooks/meta/{sessionId}` (`MetaWebhookController`)
3. **المصادقة والهوية (5 مسارات):**
   - `POST /api/auth/{login,signup-trial,verify-otp,forgot-password,reset-password}`
4. **المتجر العام والملفات والتتبع (21 مسارًا):**
   - `GET /api/products`, `GET /api/products/{id}`, `GET /api/product-categories`, `GET /api/brands*`, `GET /api/product-families*`, `GET /api/product-attributes`
   - `GET /api/media/{path}` (`where('path', '(?:tenants|catalog)/.*')`)
   - `GET /api/public/plans`, `GET /api/public/storefront`, `POST /api/public/storefront/orders`, `GET /api/public/invoices/{token}.pdf` (`throttle:60,1`)
   - `GET /api/theme/active`, `GET /api/themes*`, `GET /api/feedbacks*`, `GET /api/system-pages*`, `GET /api/page-sections*` (كل `apiResource` مقيدة بـ `->only(['index', 'show'])`)
   - `GET /api/maintenance-tickets/track/{ticketNumber}`, `GET /api/warranties/check`

### ب. مسارات `super_admin` غير المقيدة بدور `owner` (أخطر الأمثلة من أصل 66 مسارًا)
- `super_admin_ops.php`: `GET/POST /api/super-admin/backups`, `GET /api/super-admin/backups/{filename}/download`, `GET /api/super-admin/error-logs`, `GET/POST/DELETE /api/super-admin/queue/failed-jobs*`, `GET /api/super-admin/system-health`
- `super_admin_tenants.php`: `POST /api/super-admin/tenants/{id}/impersonate`, `POST /api/super-admin/impersonation/end`, `GET/POST /api/super-admin/kill-switches*`, `apiResource /api/super-admin/tenants`
- `super_admin_billing_cms.php`: `GET/POST /api/super-admin/settings`, `POST /api/super-admin/settings/nova/{test-voice,test-text,sync-elevenlabs}`, `system-pages`, `page-sections`, `themes`, `feedbacks`
- `super_admin_plans_devices.php`: `apiResource /api/super-admin/plans`, `overrides`, `devices/{approve,revoke,destroy}`, `domain/{update,verify}`
- `super_admin.php` (Legacy): `tenants`, `plans`, `settings` (`GET/POST`), `system-health`, `analytics`, `themes`, `system-pages`, `page-sections`, `feedbacks`

---

## 4. مصفوفة عزل نماذج البيانات (`Eloquent Models` — 132 نموذجًا `[measured]`)

- **نماذج تطبق `BelongsToTenant`:** **103** نموذجًا.
- **نماذج بدون `BelongsToTenant`:** **29** نموذجًا، تنقسم إلى فئتين:

### الفئة 1: 13 نموذجًا تحتوي `tenant_id` أو علاقة `tenant()` لكنها **لا تستخدم `BelongsToTenant`** (أولوية قصوى لـ Track 1!)
| النموذج | الملف | السبب المحتمل / الخطر للفحص في Track 1 |
|---|---|---|
| `AppNotification` | `apps/backend/app/Models/AppNotification.php` | قد يكون لمستخدمي السوبر أدمن والتجار معًا — خطر Cross-Tenant Read/MarkRead/Delete إذا غاب شرط `tenant_id` في `NotificationController` |
| `AuditLog` | `apps/backend/app/Models/AuditLog.php` | سجلات تدقيق المنصة والمتاجر — فحص عزل القراءة عن المتاجر الأخرى |
| `ImageSearchLog` | `apps/backend/app/Models/ImageSearchLog.php` | سجل بحث الصور per-tenant — فحص `QuotaGuardService` و`ProductImageSearchService` |
| `ImpersonationSession` | `apps/backend/app/Models/ImpersonationSession.php` | جلسات انتحال السوبر أدمن (عابر للشركات بطبيعته) — فحص عدم قابلية الوصول له من غير السوبر أدمن |
| `InvoiceTemplate` | `apps/backend/app/Models/InvoiceTemplate.php` | يدعم قوالب نظامية (`tenant_id = null`) وقوالب خاصة بالمتجر — **خطر عالٍ جدًا للـ IDOR Cross-Tenant** في `InvoiceTemplateController` و`PrintController`! |
| `KillSwitch` | `apps/backend/app/Models/KillSwitch.php` | كيان منصة مركزي (عابر للشركات) — التحقق من عدم وصول التاجر إليه |
| `NotificationEventRule` | `apps/backend/app/Models/NotificationEventRule.php` | قواعد إشعارات per-tenant — فحص `NotificationController` ضد تعديل قواعد متجر آخر |
| `NotificationPreference` | `apps/backend/app/Models/NotificationPreference.php` | تفضيلات إشعارات — فحص العزل بالـ `user_id` و`tenant_id` |
| `PlatformInvoice` | `apps/backend/app/Models/PlatformInvoice.php` | فواتير اشتراكات التجار (سوبر أدمن) — فحص وصول التاجر لفواتيره فقط |
| `PushSubscription` | `apps/backend/app/Models/PushSubscription.php` | اشتراكات Web Push — فحص منع إرسال/حذف اشتراك مستخدم آخر أو متجر آخر |
| `TemplateRevision` | `apps/backend/app/Models/TemplateRevision.php` | نسخ احتياطية للقوالب — **خطر عالٍ للـ Cross-Tenant Restore** في `TemplateCenterController::restoreRevision`! |
| `TenantStoreProfile` | `apps/backend/app/Models/TenantStoreProfile.php` | ملف إعدادات وهوية المتجر — فحص عزل القراءة والتعديل في `StoreSettingsController` |
| `User` | `apps/backend/app/Models/User.php` | يشمل السوبر أدمن (`tenant_id = null`) ومستخدمي المتاجر — **خطر حرج** عند أي استعلام `User::find($id)` في HR/Auth/RBAC بدون شرط `tenant_id`! |

### الفئة 2: 16 نموذجًا مركزيًا/مشتركًا بدون `tenant_id` مباشر (يُتحقق من علاقاتها في Track 1)
`CatalogTheme`, `FeedbackVote`, `GlobalCatalogProduct`, `GuidedTour`, `GuidedTourStep`, `OtpVerification`, `PageActionMeta`, `PageSection`, `RolePermission`, `SharedProductMedia`, `SubscriptionPlan`, `SupervisorOverrideLog`, `SystemPage`, `SystemSetting`, `Tenant`, `Theme`.  
*(تنبيه خاص: يجب فحص `RolePermission` و`SupervisorOverrideLog` و`OtpVerification` و`FeedbackVote` في Tracks 1–2 للتأكد من ربطها المحكم بالـ `tenant_id` عبر الوالد أو الأعمدة.)*

### ملاحظة Mass Assignment (`[measured]`)
**128 من أصل 132 نموذجًا** تعرّف `protected $guarded = [];` — هذا ليس ثغرة بحد ذاته طالما الـ Controllers تستخدم `$request->validate(...)` أو `only(...)` ولا تمرر `$request->all()` أو تسمح بكتابة `tenant_id` / `user_type` / `role_id` / `is_active`؛ سيتم فحص هذا بدقة في Track 1 وTrack 2.
