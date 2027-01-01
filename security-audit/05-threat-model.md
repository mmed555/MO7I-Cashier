# 05 — نمذجة التهديدات (Threat Model — MO7I-Cashier)

> **المرحلة:** المرحلة الثانية (Threat Modeling)  
> **تاريخ الإعداد:** 2026-12-31 (`[measured]` من البنية الفعلية والكود في `main` @ `90753df`)  
> **المنهجية:** تم بناء **14 سيناريو تهديد واقعيًا ومحددًا** بخصائص `MO7I-Cashier` تغطي جميع شخصيات المهاجمين الـ 10 المطلوبة، مرتبة حسب **الاحتمالية × الأثر** ومرتبطة مباشرةً بحدود الثقة (`TB-01`–`TB-12`) ووحدات التغطية (`COV-01`–`COV-21`).  
> **انضباط منهجي:** هذه السيناريوهات تمثل **فرضيات تهديد مستهدفة للتحقق في المرحلة الخامسة**؛ لا يُعدّ أي منها ثغرة مؤكدة (`Confirmed`) قبل إثبات مسار الاستغلال الفعلي في الكود أو عبر اختبار SQLite `:memory:` معزول.

---

## 1. ملخص مصفوفة التهديدات (Prioritized Threat Scenarios)

| المعرّف | السيناريو | شخصية المهاجم | حد الثقة | الاحتمالية | الأثر | الأولوية | المسار |
|---|---|---|---|---|---|---|---|
| **TM-01** | تجاوز عزل الشركات عبر حقن `X-Tenant-Slug` / `X-Tenant-Custom-Domain` مباشرة على `/api/*` | `P4/P5` (مستخدم/مدير متجر A) | `TB-01`, `TB-02` | **عالية** | **حرج** | **P0 — قصوى** | Track 1 |
| **TM-02** | تسريب أو تعديل بيانات Cross-Tenant عبر النماذج الـ 13 التي تفتقد `BelongsToTenant` أو استدعاءات `withoutGlobalScopes()` (339 موضعًا) أو Queue/Console | `P4/P5` (مدير متجر A) أو `P0` | `TB-02` | **عالية** | **حرج** | **P0 — قصوى** | Track 1 |
| **TM-03** | اختراق أو التلاعب بحمولات المزامنة Offline (`POST /api/sync/batch`) — غياب المصادقة أو تزوير الأسعار/الخصومات/المستأجر أو Replay | `P0` أو `P4/P5` (عابث بالمزامنة) | `TB-03`, `TB-07` | **عالية** | **حرج** | **P0 — قصوى** | Track 3 |
| **TM-04** | تصعيد صلاحيات موظف دعم المنصة (`PlatformStaff` غير Owner) للاستيلاء على النسخ الاحتياطية `pg_dump` أو انتحال متاجر أو تعديل `SystemSetting` أو تعطيل المنصة بـ `KillSwitch` | `P6` (موظف دعم/فوترة بالمنصة) | `TB-05`, `TB-06` | **متوسطة-عالية** | **حرج** | **P0 — قصوى** | Track 2 & 6 |
| **TM-05** | استغلال HTML-to-PDF (Gotenberg 8 / Chromium / TCPDF) عبر قوالب الفواتير المخصصة لتنفيذ SSRF نحو شبكة الـ VPS الداخلية (`127.0.0.1`) أو قراءة ملفات محلية `file://` | `P5` (مدير متجر خبيث) أو `P4` | `TB-08` | **عالية** | **حرج** | **P0 — قصوى** | Track 4 |
| **TM-06** | استغلال `MediaController::importFromUrl` أو BYOK `NovaProviderResolver` أو `SaqrSettingsTestController` لتجاوز `RemoteUrlSecurityGuard` والوصول لـ Gotenberg/Redis/PostgreSQL/PHP-FPM | `P5` (مدير متجر خبيث) أو `P6` | `TB-08` | **متوسطة** | **حرج** | **P1 — عالية** | Track 4 & 5 |
| **TM-07** | رفع حزمة ثيم ZIP/SVG خبيثة عبر `storefront-themes/custom-upload` (Zip Slip / Symlink / SVG Stored XSS) لسرقة توكنات `localStorage` لتجار وزوار المتجر | `P5` (مدير متجر خبيث) | `TB-09`, `TB-12` | **متوسطة** | **حرج** | **P1 — عالية** | Track 4 & 6 |
| **TM-08** | تجاوز صلاحيات الكاشير أو العميل على المسارات الـ 85 المحمية بـ `auth:sanctum` فقط (إلغاء فاتورة/مرتجع، تحصيل، نقاط ولاء، فتح درج، أو استغلال `verify-pin` و`SupervisorOverride`) | `P2/P4` (عميل متجر / كاشير) | `TB-04`, `TB-07` | **عالية** | **عالي** | **P1 — عالية** | Track 2 & 3 |
| **TM-09** | تلاعب مالي وسباقات تزامن (Race Conditions / Double Spend) في المحافظ الرقمية، الكوبونات، المرتجعات المتكررة، `safe-drop`، والعد الأعمى للوردية | `P2/P4/P5` (عميل / كاشير / مدير) | `TB-07` | **متوسطة-عالية** | **عالي** | **P1 — عالية** | Track 3 |
| **TM-10** | تزوير Webhooks الدفع (Stripe / Paymob) لترقية باقة مجانًا، أو تزوير Webhooks واتساب (Meta / Wasender) لحقن Stored XSS أو تسريب محادثات Inbox بين الشركات | `P1` (مرسل Webhook مزيف) | `TB-10` | **متوسطة** | **عالي** | **P1 — عالية** | Track 4 |
| **TM-11** | حقن الأوامر (Prompt Injection مباشر أو غير مباشر) ضد Nova AI أو Saqr Voice لتنفيذ أدوات خارج صلاحيات المستخدم أو خارج الـ Tenant أو استنزاف رصيد الـ Tokens | `P4/P5` أو `P0` (عبر اسم منتج/رسالة واتساب) | `TB-11` | **متوسطة-عالية** | **عالي** | **P1 — عالية** | Track 5 |
| **TM-12** | وصول زائر غير مسجل أو مندوب توصيل إلى بيانات غير مصرح بها عبر `/api/mobile-audit/*` أو `/api/media/{path}` أو `/track/{ticketNumber}` أو `/api/delivery/driver/*` أو إنشاء طلبات متجر بأسعار مزورة | `P0` (زائر) و`P3` (مندوب توصيل) | `TB-01`, `TB-03`, `TB-04` | **متوسطة-عالية** | **متوسط-عالي** | **P2 — متوسطة-عالية** | Track 1, 2, 3, 4 |
| **TM-13** | هجوم MITM أو تسميم سلسلة التوريد على نظام تحديثات Flutter (`packages/muqtaren_updates`) أو حقن أوامر طابعة/درج (`packages/muqtaren_print`) أو سرقة بيانات SQLite المحلية | مهاجم شبكة MITM / وصول محلي للجهاز | `TB-12` | **منخفضة-متوسطة** | **عالي** | **P2 — متوسطة** | Track 6 |
| **TM-14** | اختراق خط أنابيب النشر CI/CD (`deploy.yml` بصلاحية `root` وActions غير مثبتة بـ SHA و`ssh-keyscan`) أو استغلال ثغرات الاعتماديات القابلة للوصول (Laravel/Symfony/TCPDF/Next.js) | مهاجم سلسلة التوريد / `P0` | `TB-12` | **منخفضة-متوسطة** | **حرج** | **P2 — متوسطة-عالية** | Track 6 |

---

## 2. التفصيل الكامل للسيناريوهات الـ 14 (Threat Scenarios Deep-Dive)

### TM-01: تجاوز عزل الشركات عبر حقن `X-Tenant-Slug` / `X-Tenant-Custom-Domain` مباشرة على `/api/*`
- **المهاجم:** مستخدم مصادق عليه في المتجر A (`P4` كاشير أو `P5` مدير متجر).
- **نقطة الدخول والمسار المتوقع:** Nginx يوجّه `/api/*` مباشرة إلى Laravel (`127.0.0.1:8101`) دون المرور بـ `apps/web/src/middleware.ts` الذي يحذف الرؤوس المزيفة. في `IdentifyTenant.php:109-123`، عند إرسال `Authorization: Bearer <TenantA_Token>` مع `X-Tenant-Slug: <TenantB_Slug>` أو `X-Tenant-Custom-Domain: <TenantB_Domain>` (وبدون `X-Tenant-ID`)، يُحتمل أن يربط Middleware سياق `current_tenant_id` بالمتجر B دون تنفيذ فحص `TENANT_MISMATCH`!
- **الهدف والأثر:** قراءة وتعديل وحذف فواتير وعملاء وخزائن ومنتجات وإعدادات **أي متجر آخر على المنصة** (اختراق كامل لعزل Multi-Tenancy).
- **وحدة التحقق:** `COV-01` (Track 1 — أولوية قصوى؛ إثبات محلي معزول على SQLite `:memory:` إن أمكن).

### TM-02: تسريب/تعديل Cross-Tenant عبر Models بلا `BelongsToTenant` و`withoutGlobalScopes()` والـ Queue/Cron
- **المهاجم:** مدير متجر A (`P5`) أو مستخدم متجر A (`P4`).
- **نقطة الدخول والمسار المتوقع:** الفحص الساكن أحصى `[measured]` **13 Model** تحتوي `tenant_id`/علاقة `tenant()` بدون `BelongsToTenant` (منها `InvoiceTemplate`, `TemplateRevision`, `TenantStoreProfile`, `AppNotification`, `NotificationEventRule`, `NotificationPreference`, `PushSubscription`, `AuditLog`, `User`)، إضافة إلى **339** استدعاء لـ `withoutGlobalScopes()` و**60** استدعاء `DB::table()`، وغياب `TenantScope` في وضع `runningInConsole()` (المهام المجدولة وQueue Workers) وغياب PostgreSQL RLS كخط دفاع ثانٍ.
- **الهدف والأثر:** وصول أفقي (IDOR Cross-Tenant) إلى قوالب فواتير أو إشعارات أو سجلات تدقيق أو منتجات متاجر أخرى.
- **وحدة التحقق:** `COV-02`, `COV-03` (Track 1).

### TM-03: اختراق المزامنة غير المتصلة (`POST /api/sync/batch`) والتلاعب بالأسعار والكميات والـ Replay
- **المهاجم:** زائر غير مسجل (`P0`) إذا افتقر `SyncController::batch` لتحقق داخلي من الهوية، أو كاشير/مدير عابث (`P4/P5`) يعدّل قاعدة SQLite المحلية أو يعترض طلب المزامنة.
- **نقطة الدخول والمسار المتوقع:** `POST /api/sync/batch` (`routes/api.php:151`) مسجل خارج `auth:sanctum`. وحتى مع وجود مصادقة داخلية، قد يقبل الخادم أسعارًا أو خصومات أو `tenant_id` أو `user_id` أو تواريخ مرسلة من العميل بدون إعادة حساب، أو يسمح بإعادة إرسال نفس العملية بـ UUID جديد/مكرر (Replay / Duplicate Stock Deduction / Phantom Sales).
- **الهدف والأثر:** تزوير فواتير ومبيعات وخصومات 100%، أو حقن عمليات في سجل متجر آخر، أو إفساد رصيد الخزنة والمخزون.
- **وحدة التحقق:** `COV-11` (Track 3 — أولوية قصوى).

### TM-04: تصعيد صلاحيات موظف دعم المنصة (`PlatformStaff` غير Owner) داخل لوحة السوبر أدمن
- **المهاجم:** موظف دعم أو فوترة في المنصة (`P6`: `user_type = super_admin` و`platform_role = support` أو `billing`).
- **نقطة الدخول والمسار المتوقع:** 66 مسارًا تحت `super_admin` في `super_admin_ops.php`, `super_admin_tenants.php`, `super_admin_billing_cms.php`, `super_admin_plans_devices.php`, و`super_admin.php` (Legacy) لا تشترط `super_admin:owner`؛ وتشمل إنشاء وتنزيل نسخ احتياطية كاملة لقاعدة البيانات (`BackupController` / `pg_dump`)، بدء جلسات انتحال لأي متجر (`ImpersonationController`)، تفعيل `KillSwitch` شامل للمنصة، تعديل `SystemSetting` (بما فيها مفاتيح البوابات والـ AI)، أو إدارة `tenants`/`plans` عبر المسارات القديمة.
- **الهدف والأثر:** سحب قاعدة بيانات المنصة بالكامل (جميع المتاجر)، انتحال أي تاجر دون تصريح، أو اختراق إعدادات الدفع والمنصة بالكامل.
- **وحدة التحقق:** `COV-07`, `COV-20` (Track 2 & Track 6 — أولوية قصوى).

### TM-05: استغلال محرك طباعة PDF (Gotenberg 8 / Chromium / TCPDF) لتنفيذ SSRF أو قراءة ملفات `file://`
- **المهاجم:** مدير متجر خبيث (`P5`) — أو أي مستخدم مصادق (`P4`) عبر `POST /api/invoice-templates/preview-pdf` و`POST /api/print/report/pdf` (المحمية بـ `auth:sanctum` فقط).
- **نقطة الدخول والمسار المتوقع:** حقن HTML/CSS مخصص في قالب فاتورة يتجاوز `CustomHtmlSanitizer` (مثل `{!! $customCss ?? '' !!}` في `document.blade.php:269`، أو `<link>`, `<iframe>`, `url()`, `<meta refresh>`, JS) ليُمرَّر إلى Gotenberg 8 (`deploy/gotenberg-compose.yml` لا يفرض `--chromium-deny-list` ولا `--chromium-disable-javascript`) أو إلى `ChromiumPdfRenderer` (`proc_open`) أو `TcpdfPdfRenderer` (`tecnickcom/tcpdf` المتأثرة بـ `PKSA-2q83-1815-s24b` Redirect SSRF).
- **الهدف والأثر:** قراءة ملفات حساسة على الحاوية/الخادم (`file://`)، أو استهداف الخدمات الداخلية على الـ VPS (`127.0.0.1:8101`, `127.0.0.1:3100`, `127.0.0.1:6379`, Metadata)، أو تنفيذ أوامر إذا كان `CHROMIUM_BINARY`/الأعلام غير محصنة.
- **وحدة التحقق:** `COV-14` (Track 4).

### TM-06: SSRF عبر استيراد الصور عن بُعد أو إعدادات الذكاء الاصطناعي BYOK والصوت
- **المهاجم:** مدير متجر خبيث (`P5`) أو موظف منصة (`P6`).
- **نقطة الدخول والمسار المتوقع:** (1) `POST /api/media/import-from-url` و`POST /api/products/media/bulk-import` عبر تجاوز `RemoteUrlSecurityGuard` (DNS Rebinding، HTTP Redirect إلى `127.0.0.1`، عناوين IPv6-mapped مثل `::ffff:127.0.0.1`، Octal/Decimal IPs)؛ (2) إعداد `base_url` مخصص في Nova BYOK (`NovaProviderResolver` / `OpenAiCompatibleClient`)؛ (3) نقاط اختبار الصوت والنص في `SaqrSettingsTestController` و`WhatsAppController::testSettings`.
- **الهدف والأثر:** فحص المنافذ الداخلية على `127.0.0.1` (Gotenberg `:3001`, PHP-FPM `:8101`, Redis `:6379`, PostgreSQL `:5432`) أو سرقة بيانات من خدمات داخلية أو تسريب مفاتيح API إلى خادم يتحكم فيه المهاجم.
- **وحدة التحقق:** `COV-12`, `COV-16`, `COV-17` (Track 4 & Track 5).

### TM-07: رفع حزمة ثيم ZIP/SVG خبيثة وسلسلة اختراق عبر XSS نحو `localStorage`
- **المهاجم:** مدير متجر خبيث (`P5`) أو مهاجم يستغل حساب مدير متجر.
- **نقطة الدخول والمسار المتوقع:** رفع ملف ZIP مخصص عبر `POST /api/storefront-themes/custom-upload` يحتوي على مسارات اجتياز (`../../` — Zip Slip)، روابط رمزية (Symlinks)، قنبلة ضغط (Zip Bomb)، أو ملفات SVG/HTML خبيثة تتجاوز `ThemeSvgSanitizer` وتُقدَّم مباشرة من Nginx عبر `/storage/*` على نفس أصل الموقع. عند اقتران ذلك بتخزين التوكن في `localStorage` وكوكي غير `HttpOnly` (`apps/web/src/lib/api.ts:116,136`)، يؤدي أي Stored XSS على نفس الأصل إلى سرقة جلسة التاجر أو السوبر أدمن فورًا.
- **الهدف والأثر:** كتابة ملفات خارج مجلد الثيم (احتمال RCE/Overwrite)، أو سرقة توكنات Sanctum عبر Stored XSS.
- **وحدة التحقق:** `COV-13`, `COV-18` (Track 4 & Track 6).

### TM-08: تجاوز صلاحيات الكاشير وعميل المتجر على نقاط الـ API المحمية بـ `auth:sanctum` فقط + استغلال PIN/Override
- **المهاجم:** كاشير منخفض الصلاحية (`P4`)، أو عميل متجر (`P2`)، أو مندوب توصيل (`P3`).
- **نقطة الدخول والمسار المتوقع:** 85 مسارًا في `api.php` محمية بـ `auth:sanctum` فقط بدون `store_manager` أو `can_action:*` — تشمل `POST /api/sales/invoices/{id}/void`، `POST /api/sales/returns/{id}/void`، `POST /api/customers/{id}/collect`، `POST /api/treasury/drawer/safe-drop`، `POST /api/treasury/shifts/close-reconciliation`، `POST /api/loyalty/{earn,redeem}`، `POST /api/coupons/redeem`، `POST /api/digital-services/transactions/execute`، و`POST /api/employees/verify-pin`. كما تشمل التحقق من إمكانية تخمين PIN أو إعادة استخدام توكن `SupervisorOverride` أو استغلال `rbac-test/*` المكشوفة في الإنتاج.
- **الهدف والأثر:** إلغاء فواتير بعد قبض النقد لسرقة الدرج، منح نقاط ولاء غير مشروعة، التلاعب بالعملاء أو التحصيل، أو تنفيذ عمليات كاشير من حساب عميل/سائق.
- **وحدة التحقق:** `COV-06`, `COV-08`, `COV-09` (Track 2 & Track 3).

### TM-09: التلاعب المالي وسباقات التزامن (Business Logic & Race Conditions) في POS والخزينة والمحافظ
- **المهاجم:** كاشير (`P4`)، مدير فرع (`P5`)، أو عميل متجر (`P2`).
- **نقطة الدخول والمسار المتوقع:** إرسال طلبات متزامنة (Concurrent Requests) لإرجاع نفس الفاتورة مرتين، أو السحب المزدوج من محفظة رقمية (`DigitalWalletController`)، أو استهلاك كوبون أحادي الاستخدام بالتوازي (`CouponController::redeem`)، أو تمرير قيم سالبة/كسرية في المبيعات والخصومات و`safe-drop`، أو قراءة الرصيد المتوقع قبل إغلاق الوردية الأعمى (`closeShiftReconciliation`).
- **الهدف والأثر:** خسارة مالية مباشرة، أرصدة سالبة أو غير متوازنة في دفتر الأستاذ، واستنزاف المخزون أو المحافظ.
- **وحدة التحقق:** `COV-08`, `COV-09` (Track 3).

### TM-10: تزوير Webhooks الفوترة (Stripe/Paymob) وواتساب (Meta/Wasender)
- **المهاجم:** مهاجم خارجي غير مصادق (`P1` مزيف) على الإنترنت.
- **نقطة الدخول والمسار المتوقع:** إرسال طلبات مزورة إلى `POST /api/webhooks/stripe`، `POST /api/webhooks/paymob`، `POST /api/webhooks/wasender/{sessionId}`، أو `GET/POST /api/webhooks/meta/{sessionId}` لاستغلال ضعف في التحقق من التوقيع (عدم استخدام `hash_equals`، قبول سر فارغ، غياب فحص Timestamp Replay أو Idempotency)، أو حقن حمولة خبيثة في رسائل WhatsApp الواردة لتنفيذ Stored XSS داخل `/admin/whatsapp/inbox` أو تسريب جلسة `{sessionId}` لمتجر آخر.
- **الهدف والأثر:** تفعيل/ترقية اشتراكات مدفوعة مجانًا، تزوير دفعات فواتير، أو استهداف مدير المتجر عبر Inbox XSS.
- **وحدة التحقق:** `COV-15` (Track 4).

### TM-11: هجمات Prompt Injection وسوء استخدام الأدوات على Nova AI وSaqr Voice (OWASP LLM & ASI)
- **المهاجم:** كاشير منخفض الصلاحية (`P4`) عبر `/api/nova/voice-command` و`/api/saqr/voice/*` (غير المحمية بـ `store_manager`)، أو مهاجم خارجي (`P0/P2`) عبر حقن تعليمات غير مباشرة داخل اسم منتج أو ملاحظة عميل أو رسالة واتساب يقرؤها النموذج.
- **نقطة الدخول والمسار المتوقع:** دفع `NovaToolRegistry` أو `SaqrVoiceToolService` إلى استدعاء أدوات حساسة (مثل قراءة تقارير مالية، إنشاء أمر شراء `generate-po`، أو استعلامات تتجاوز دور المستخدم أو حدود `tenant_id`) إذا كانت الصلاحية مفروضة في الـ Prompt فقط وليس في كود الخادم، أو استنزاف حصة الـ Tokens/مفاتيح BYOK/ElevenLabs.
- **الهدف والأثر:** تسريب بيانات مالية أو تنفيذ عمليات إدارية غير مصرح بها أو تكبيد التاجر/المنصة تكاليف API باهظة.
- **وحدة التحقق:** `COV-16`, `COV-17` (Track 5).

### TM-12: استغلال نقاط الدخول العامة وتطبيق السائق والجرد الميداني (`/mobile-audit`, `/media`, `/track`, `/delivery/driver`)
- **المهاجم:** زائر غير مسجل (`P0`) أو مندوب توصيل (`P3`).
- **نقطة الدخول والمسار المتوقع:** (1) اختراق جلسة الجرد الميداني `/api/mobile-audit/*` (مستثناة من `TenantScope` و`auth:sanctum`) عبر تخمين التوكن أو إعادة استخدام جلسة بعد الإرسال؛ (2) Path Traversal أو قراءة ملفات متاجر أخرى عبر `GET /api/media/{path}`؛ (3) تعداد/كشف بيانات عملاء عبر `GET /api/maintenance-tickets/track/{ticketNumber}` و`GET /api/warranties/check` و`GET /api/public/invoices/{token}.pdf`؛ (4) تزوير أسعار المنتجات عند إنشاء طلب في `POST /api/public/storefront/orders`؛ (5) وصول سائق لطلبات سائقين آخرين عبر `POST /api/delivery/driver/orders/{id}/status`.
- **الهدف والأثر:** تسريب بيانات عملاء ومرفقات، تلاعب بمخزون الجرد، شراء منتجات بأسعار مخفضة، أو تلاعب بحالات التوصيل والتحصيل.
- **وحدة التحقق:** `COV-04`, `COV-10`, `COV-12`, `COV-06` (Tracks 1–4).

### TM-13: اختراق عملاء Flutter Desktop/Mobile عبر تحديثات MITM أو حقن ESC/POS أو قراءة SQLite المحلية
- **المهاجم:** مهاجم على نفس الشبكة المحلية (MITM على شبكة المتجر/Wi-Fi) أو مستخدم لديه وصول لمحطة POS مشتركة.
- **نقطة الدخول والمسار المتوقع:** (1) اعتراض طلب التحديث في `packages/muqtaren_updates` (`releases.muqtaren.com`) إذا لم يتحقق التطبيق من SHA-256 أو توقيع رقمي أو سمح بروابط غير HTTPS/نطاقات خارجية؛ (2) حقن أوامر تحكم خام في الطابعة أو فتح الدرج عبر حقول الفاتورة/اسم المنتج في `packages/muqtaren_print` (ESC/POS injection)؛ (3) استخراج بيانات المبيعات والعملاء من قاعدة Drift SQLite المحلية غير المشفرة على جهاز الكاشير.
- **الهدف والأثر:** تنفيذ كود خبيث على جميع أجهزة الكاشير Windows/Android، فتح درج النقود عن بُعد عبر بيانات فاتورة، أو تسريب قاعدة بيانات المبيعات المحلية.
- **وحدة التحقق:** `COV-19` (Track 6).

### TM-14: اختراق سلسلة التوريد وCI/CD (`deploy.yml`) واستغلال ثغرات الاعتماديات القابلة للوصول
- **المهاجم:** مهاجم يستغل Action غير مثبت بـ SHA أو هجوم MITM على SSH عند النشر (`ssh-keyscan` دون تحقق بصمة مسبق)، أو مهاجم خارجي يستغل ثغرات قابلة للوصول في `laravel/framework`, `symfony/http-foundation`, `tecnickcom/tcpdf`, `next`.
- **نقطة الدخول والمسار المتوقع:** `.github/workflows/deploy.yml` يملك وصول `root` كامل إلى الـ VPS (`187.126.11.41`) ويستخدم `actions/checkout@v4` بدون SHA pinning ودون `permissions:` محدودة ومع `ssh-keyscan` ديناميكي. بالتوازي، يحتوي المشروع على حزم بها ثغرات DoS/ReDoS/SSRF (مفصّلة في `11-dependency-audit.md`).
- **الهدف والأثر:** اختراق كامل خادم الإنتاج بجميع قواعد بياناته وأسراره (`apps/backend/.env`)، أو إيقاف الخدمة (DoS) عبر طلبات JSON/`Cache-Control` مصممة خصيصًا.
- **وحدة التحقق:** `COV-21` (Track 6).
