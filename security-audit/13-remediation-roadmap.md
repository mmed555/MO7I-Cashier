# 13 — خارطة طريق الإصلاح الأمني (5-Phase Remediation Roadmap)

> **المشروع:** MUQTAREN Cashier (`MO7I-Cashier`)  
> **الحكم الحالي:** **`NO-GO`** (9 Critical + 8 High + 11 Medium + 8 Low Confirmed، و5 بنود `Needs Validation`)  
> **القاعدة التنفيذية:** لا يُبدأ بأي تعديل كود (المرحلة 8) قبل موافقة المالك الصريحة؛ وكل ثغرة تُعالج على Branch مستقل وفق الـ **Fix Prompt** الخاص بها، مع اختبار انحدار TDD (`$tdd`) يثبت فشل السلوك قبل الإصلاح ونجاحه بعده.

---

## المرحلة 1 — إطفاء الحرائق الحرجة للعزل والسوبر أدمن والـ Webhooks (P0 — فورية / 24–72 ساعة)

> **الهدف:** إغلاق كل مسار يتيح اختراق متجر آخر، أو الاستيلاء على المنصة، أو تسريب رموز القفل والـ PII للعموم، أو SSRF عبر PDF، أو اختراق بيانات عبر Webhook/AI.

| الترتيب | Finding ID | العنوان المختصر | الجهد التقديري | شرط الإغلاق |
|---:|---|---|---|---|
| 1 | **`MO7I-SEC-001`** | إغلاق `X-Tenant-Slug` و`X-Tenant-Custom-Domain` في `IdentifyTenant` + فحص `tenant_id` في `EnsureStoreManager` و`ActionPermissionMiddleware` | 0.5 يوم | `403 TENANT_MISMATCH` في كل اختبارات العزل |
| 2 | **`MO7I-SEC-002`** | تقييد `warranties/check` و`track/{ticketNumber}` بـ `tenant_id` + DTO صارم + إخفاء `passcode` و`national_id` و`purchase_price` + `throttle` | 0.5 يوم | 0 تسريب PII/Passcode + عزل متاجر تام |
| 3 | **`MO7I-SEC-003`** | فرض مصفوفة أدوار `super_admin:owner` على الـ 65 مسارًا العام + منع استهداف `owner` في `KillSwitchController` | 1 يوم | Matrix Test يعيد `403` لـ `support`/`billing` |
| 4 | **`MO7I-SEC-004`** | حظر توكنات `impersonation` داخل `EnsureSuperAdmin` + تقييدها زمنيًا وبمتجر واحد فقط | 0.5 يوم | `403` لتوكن الانتحال على كل `/api/super-admin/*` |
| 5 | **`MO7I-SEC-009`** | فرض `X-Hub-Signature-256` (Fail-Closed) في `MetaWebhookController` + فصل أدوات Nova AI عن الرد التلقائي على WhatsApp بالكود | 1 يوم | `401/403` بدون توقيع + 0 أدوات مالية في Auto-Reply |
| 6 | **`MO7I-SEC-010`** | استبدال `CustomHtmlSanitizer` بـ DOM/CSS Allowlist + تقييد `preview-pdf` + تحصين `gotenberg-compose.yml` (`--chromium-disable-javascript=true`, deny-list, `internal: true`) | 1.5 يوم | فشل كل محاولات تجاوز HTML/CSS/SVG + عزل Gotenberg |
| 7 | **`MO7I-SEC-011`** | إضافة `$hidden` في `Tenant` وإسقاط حقول `GET /api/feedbacks` (يقطع الإمداد عن `MO7I-SEC-001`) | 0.25 يوم | 0 تسريب `slug`/`nova_settings`/Stripe IDs |

---

## المرحلة 2 — تحصين السلامة المالية، المزامنة Offline، والفوترة (P0 — حتمية قبل الإطلاق / 3–5 أيام)

> **الهدف:** إعادة بناء الثقة الكاملة في الدفاتر المالية والمخزون واشتراكات SaaS ومنع الاحتيال الداخلي والخارجي.

| الترتيب | Finding ID | العنوان المختصر | الجهد التقديري | شرط الإغلاق |
|---:|---|---|---|---|
| 1 | **`MO7I-SEC-007`** | منع الترقية المجانية في `change-plan` + ربط Paymob/Stripe بسجل دفع خادم موقّع + التحقق من المبلغ + Idempotency ذري قبل التفعيل + Fail-Closed | 1.5 يوم | فشل الترقية المجانية، التلاعب بالمبلغ، وإعادة الإرسال |
| 2 | **`MO7I-SEC-005`** | تحصين `POST /api/sync/batch`: صلاحية `pos_sell`، اشتراط جهاز معتمد مسبقًا (`pending` للمجهول)، تجاهل `conversion_factor` العميل، التحقق من التسعير وترحيل GL/Safe | 2 يوم | نجاح `OfflineSyncSecurityTest` كاملًا |
| 3 | **`MO7I-SEC-006`** | إغلاق العيوب الـ 6 في `SalesController` و`TreasuryController` (السعر من الكتالوج، تجميع بنود المرتجع تحت `lockForUpdate`، قيد عكسي لـ `void`، ملكية الوردية، `safe-drop` للدرج فقط، `max:sent_amount` في `confirmTransfer`، إصلاح مضاعفة `opening_balance`) | 2 يوم | نجاح `PosTreasuryIntegrityTest` كاملًا |
| 4 | **`MO7I-SEC-008`** | فرض RBAC وملكية المندوب وفحص COD والفواتير في `CustomerController` و`DeliveryController` و`LoyaltyPointController` | 1 يوم | `403/422` لكافة محاولات الكاشير/المندوب |

---

## المرحلة 3 — إغلاق الثغرات العالية (High) وبوابات التحقق البيئي قبل الإطلاق (P1 — 3–5 أيام)

> **الهدف:** إغلاق جميع الثغرات الـ High المتبقية وإتمام بوابات التحقق على بيئة الإنتاج/Staging (`Needs Validation`) للوصول إلى حالة **`GO`** / **`CONDITIONAL GO`**.

| الترتيب | Finding ID | العنوان المختصر | الجهد التقديري | شرط الإغلاق |
|---:|---|---|---|---|
| 1 | **`MO7I-SEC-012`** | حماية `GET /api/products` و`/api/product-families` من كشف `purchase_price` والمنتجات المخفية | 0.5 يوم | 0 حقول تكلفة أو منتجات مخفية للعموم |
| 2 | **`MO7I-SEC-013`** | فرض مصفوفة RBAC لكل أداة في `SaqrVoiceToolService` وكل نوع مستند في `PrintController` | 0.5 يوم | `403` للكاشير/السائق على الخزينة وفواتير الشراء |
| 3 | **`MO7I-SEC-014`** | إغلاق SSRF في `nova_base_url` و`WebPushService`، منع تسريب المفاتيح المخزنة في `testText`/`Wasender`، وتقييد `DocumentDataBuilder` بنطاق `tenants/{id}/` | 1 يوم | نجاح `SsrfAndStorageScopeTest` |
| 4 | **`MO7I-SEC-016`** | إزالة تصعيد اسم الدور `"Store Admin"`، إضافة `throttle` لجميع مسارات Auth/PIN/Override، ربط `cashier_id` بـ `auth()->id()`، تفعيل `sanctum.expiration`، إلغاء التوكنات عند Reset، وتنقيح OTP من `whatsapp_message_logs` | 1.5 يوم | نجاح `AuthRbacHardeningTest` |
| 5 | **`MO7I-SEC-017`** | حماية `POST /api/public/storefront/orders` (`is_active` + `throttle` + `pending`)، منع `message_type: otp` من اختطاف جلسة واتساب المركزية، إغلاق ثغرة حصة Saqr Voice، وإغلاق Zip Bombs في الثيمات والوسائط + كوبون/المحفظة الرقمية | 1.5 يوم | نجاح `ResourceAbuseAndZipGuardTest` |
| 6 | **`MO7I-SEC-018`** | تحديث حزم Composer القابلة للوصول (`tecnickcom/tcpdf`, `symfony/http-foundation`, `laravel/framework`, `egulias/email-validator`) | 0.5 يوم | 0 تنبيهات High/Critical قابلة للوصول في `composer audit` |
| 7 | **`MO7I-NV-001`–`005`** | التحقق وإغلاق بنود الـ VPS الحي (Nginx، `.env` الإنتاجي، تدوير الحسابات الافتراضية، Redis/PG/Gotenberg firewall، Staging PG concurrency tests) | 1–2 يوم | تقرير توثيق وإغلاق لكل بند `NV` |

---

## المرحلة 4 — إغلاق الثغرات المتوسطة والمنخفضة وتحصين الـ VPS والـ CI/CD والعملاء (P2 — 1–2 أسبوع)

| Finding IDs | النطاق | أبرز الأعمال |
|---|---|---|
| **`MO7I-SEC-015`**, **`MO7I-SEC-025`** | Infra & CI/CD | تشغيل `mo7i-cashier-web` بمستخدم غير `root`، مستخدم نشر محدود، استبدال `ssh-keyscan` بـ `SSH_KNOWN_HOSTS`، تثبيت GitHub Actions بـ Commit SHA وإغلاق 12 تنبيه `zizmor`، إضافة `environment: production` |
| **`MO7I-SEC-019`**, **`MO7I-SEC-020`**, **`MO7I-SEC-027`** | Multi-Tenant Hygiene | عزل `PushSubscription` و`ThemePackageVersion`، تنظيف `current_tenant_id` في `Queue::before/after/failing`، حماية الإشعارات البثية و`stamps/` |
| **`MO7I-SEC-021`**, **`MO7I-SEC-022`**, **`MO7I-SEC-023`**, **`MO7I-SEC-028`** | Backend Defense | تحويل `ThemeSvgSanitizer` إلى Allowlist، تثبيت IP في `RemoteUrlSecurityGuard` (`CURLOPT_RESOLVE`)، إضافة `lockForUpdate()` في HR/Payroll/AP/Quotations، تفعيل 2FA افتراضيًا وحماية Seeders، وإخفاء `$e->getMessage()` في Nova |
| **`MO7I-SEC-024`**, **`MO7I-SEC-031`**, **`MO7I-SEC-032`**, **`MO7I-SEC-036`** | Web (Next.js 16) | إصلاح ترتيب حارس `middleware.ts` وحماية `/super-admin`، إضافة ترويسات الأمان في `next.config.ts` و`Secure` على الكوكي، إصلاح `sw-notifications.js` و`nova-ai-drawer.tsx`، ترقية `next >= 16.2.11`، وحجب `/api/rbac-test/*` في الإنتاج |
| **`MO7I-SEC-026`**, **`MO7I-SEC-029`**, **`MO7I-SEC-030`**, **`MO7I-SEC-033`**, **`MO7I-SEC-034`**, **`MO7I-SEC-035`** | Flutter & Hygiene | قائمة بيضاء لمسار USB وتنقية ESC/POS في `muqtaren_print`، توقيع Ed25519 وSHA-256 في `muqtaren_updates`، مسح/تشفير SQLite عند الخروج + `allowBackup="false"`، تحييد CSV Formulas، وتقييد `page_context`/SSE |

---

## المرحلة 5 — التحصين المعماري طويل الأمد والحوكمة المستمرة (P3 — مستمر / ما بعد الإطلاق)

1. **`MO7I-INFO-001` (PostgreSQL 18 RLS):** تطبيق سياسات Row-Level Security على الجداول الحساسة باستخدام دور DB غير `BYPASSRLS` كشبكة أمان نهائية.
2. **`MO7I-INFO-002` (Web `HttpOnly` Cookies):** ترحيل جلسات الويب (بدءًا بـ `/super-admin` ثم `/admin`) من `localStorage` إلى كوكيز `HttpOnly; Secure; SameSite=Lax` عبر BFF أو Sanctum Stateful Auth.
3. **`MO7I-INFO-003` & `MO7I-INFO-004` (CI Security Gates):** فرض `composer audit`, `npm audit`, `osv-scanner`, `gitleaks`, `zizmor`, ومجموعة اختبارات الانحدار الأمنية PHPUnit (`tests/Feature/Security/*`) كشرط إلزامي لدمج أي PR، وتعطيل `storage.local` إن لم يكن مستخدمًا، وعزل `releases.muqtaren.com` على CDN/R2 منفصل وتوقيع مثبّت Windows بـ Authenticode.
