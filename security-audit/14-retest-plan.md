# 14 — خطة إعادة الاختبار والتحقق من الإصلاحات (Retest & TDD Regression Plan)

> **المشروع:** MUQTAREN Cashier (`MO7I-Cashier`)  
> **الهدف:** ضمان أن كل ثغرة مؤكدة (Critical/High/Medium/Low) وكل بند `Needs Validation` يتم إغلاقه بدليل تجريبي قابل للتكرار (`[measured]`) قبل رفع الحكم من **`NO-GO`** إلى **`GO`**.

---

## 1. تحويل مجموعة التحقق التجريبي إلى اختبارات انحدار دائمة (`$tdd`)

خلال المراجعة، أثبتت مجموعة الاختبارات المعزولة (18 اختبارًا، 92 Assertion) وجود الثغرات فعليًا. عند تنفيذ كل إصلاح في المرحلة 8 (بعد موافقة المالك)، تُحوَّل كل حالة إلى اختبار انحدار دائم تحت `apps/backend/tests/Feature/Security/` **بعكس التوقعات** (حيث يجب أن **يُرفض** الهجوم بعد الإصلاح):

| ملف الاختبار المستهدف (`apps/backend/tests/Feature/Security/`) | الثغرات المغطاة | معيار النجاح بعد الإصلاح (`PASS`) |
|---|---|---|
| `TenantIsolationTest.php` | `MO7I-SEC-001`, `MO7I-SEC-019`, `MO7I-SEC-020`, `MO7I-SEC-027` | إرجاع `403 TENANT_MISMATCH` عند إرسال `X-Tenant-Slug` أو `X-Tenant-Custom-Domain` أو `X-Tenant-ID` أو `Host` لمتجر آخر؛ عدم الكتابة فوق `PushSubscription` أو `ThemePackageVersion` لمتجر آخر؛ تفريغ `current_tenant_id` بعد كل Queue Job. |
| `PublicExposureTest.php` | `MO7I-SEC-002`, `MO7I-SEC-011`, `MO7I-SEC-012`, `MO7I-SEC-017` | عدم ظهور `passcode`, `national_id`, `phone_1`, `purchase_price`, `slug`, `nova_settings`, `stripe_customer_id` في `warranties/check`, `feedbacks`, `products`, `product-families`؛ رفض طلب المتجر العام لمتجر موقوف أو منتج مخفي + تفعيل `429`. |
| `SuperAdminAndImpersonationTest.php` | `MO7I-SEC-003`, `MO7I-SEC-004` | إرجاع `403` لـ `support`/`billing` على كل مسار `owner`-only (النسخ الاحتياطي، الإعدادات، KillSwitch، الموظفين، الانتحال)؛ رفض استهداف `owner` في KillSwitch؛ إرجاع `403` لتوكن الانتحال على كل مسارات `/api/super-admin/*` والانتحال المتسلسل. |
| `OfflineSyncSecurityTest.php` | `MO7I-SEC-005` | رفض دور `driver` أو جهاز غير معتمد بـ `403`؛ عدم اعتماد الجهاز المجهول تلقائيًا (`status = pending`)؛ تجاهل `conversion_factor` العميل وخصم `ProductUnit->factor` من DB؛ فرض التسعير/الضبط المالي وIdempotency ذري وترحيل GL/Safe. |
| `PosTreasuryIntegrityTest.php` | `MO7I-SEC-006`, `MO7I-SEC-008`, `MO7I-SEC-023` | رفض سعر `0` بدون صلاحية/Override؛ تجميع بنود المرتجع المكررة ورفض التجاوز؛ حساب `discount_reverted` على الخادم؛ قيد عكسي لـ `voidInvoice`؛ رفض إغلاق وردية غيره و`safe-drop` من `main_safe`؛ رفض `received_amount > sent_amount`؛ تساوي `Safe.current_balance === opening_balance`؛ منع تلاعب الكاشير/المندوب بـ `customers`/`delivery`/`loyalty`. |
| `BillingWebhookSecurityTest.php` | `MO7I-SEC-007` | رفض ترقية مجانية في `change-plan`؛ رفض Paymob webhook بمبلغ أقل من سعر الباقة أو `order.data` معدل؛ تجاهل Replay دون تمديد الاشتراك؛ Fail-Closed عند فراغ سر Stripe/Paymob في كل البيئات. |
| `MetaWebhookAndAiSecurityTest.php` | `MO7I-SEC-009`, `MO7I-SEC-013`, `MO7I-SEC-017`, `MO7I-SEC-028`, `MO7I-SEC-034` | رفض `POST /api/webhooks/meta/{id}` بدون `X-Hub-Signature-256` صالح؛ 0 أدوات مالية متاحة لـ Nova من مسار WhatsApp Auto-Reply؛ `403` للكاشير على `saqr/voice/tool (treasury_balance)` و`/api/print/purchase_invoice/*`؛ احتساب الجلسات النشطة في حصة Saqr؛ حظر `message_type: otp` على الجلسة المركزية. |
| `PdfSsrfAndUploadSecurityTest.php` | `MO7I-SEC-010`, `MO7I-SEC-014`, `MO7I-SEC-017`, `MO7I-SEC-021`, `MO7I-SEC-022`, `MO7I-SEC-033` | تجريد تداخل `CustomHtmlSanitizer` (HTML/CSS/SVG)؛ تقييد `preview-pdf`؛ حظر Loopback/RFC1918 في `nova_base_url` و`WebPush`؛ عدم إرسال `nova_api_key` المخزّن لـ `base_url` مخصص؛ حصر `DocumentDataBuilder` بـ `tenants/{id}/`؛ رفض Zip Bomb قبل فك الضغط في الذاكرة؛ تحييد CSV Formulas. |
| `AuthRbacHardeningTest.php` | `MO7I-SEC-016`, `MO7I-SEC-028`, `MO7I-SEC-036` | رفض حجز اسم دور `"Store Admin"`/`"Super Admin"`؛ فرض `429` على Auth/OTP/Reset/PIN/Override؛ عدم تجاوز قفل الوردية عند حذف `cashier_id`؛ انتهاء صلاحية التوكن (`sanctum.expiration != null`) وإلغاء التوكنات بعد `reset-password`؛ عدم حفظ OTP بنص واضح في `whatsapp_message_logs`؛ تعطيل `UserAndRoleSeeder` و`/api/rbac-test/*` في الإنتاج. |

---

## 2. أوامر التحقق الآلي الإلزامية قبل الـ GO (Staging / CI)

### أ. Backend (PHP / Laravel / PostgreSQL 18.7)
```bash
# 1. تشغيل مجموعة اختبارات الأمان الكاملة على PostgreSQL 18.7 (وليس SQLite فقط)
cd apps/backend
php artisan test tests/Feature/Security/

# 2. التحقق من صفرية الثغرات القابلة للوصول في الاعتماديات
composer audit --locked

# 3. التحقق من جدول المسارات الفعلي في وضع الإنتاج (غياب rbac-test، تغطية throttle، وأدوار super_admin)
APP_ENV=production php artisan route:list --json | jq '[.[] | select(.uri | startswith("api/rbac-test"))]'
```

### ب. اختبار التزامن الحقيقي على PostgreSQL 18.7 (`MO7I-NV-005`)
تنفيذ 10 طلبات HTTP متوازية متزامنة (عبر `k6` أو PHP parallel worker script على بيئة Staging معزولة) ضد:
1. `POST /api/sales/returns` بنفس البند ← نجاح واحد فقط ورفض الباقي، دون تجاوز الكمية المباعة.
2. `POST /api/treasury/transfers/{id}/confirm` ← اعتماد واحد فقط (`status = completed`) ورفض 9 طلبات بـ `409/422`.
3. `POST /api/webhooks/paymob` بنفس `transaction_id` ← تفعيل واحد فقط دون تمديد مكرر.
4. صرف سلفة/راتب وتحويل عرض سعر (`MO7I-SEC-023`) ← تنفيذ واحد فقط.

### ج. Web & Sync Engine (Next.js 16 / TypeScript)
```bash
npm run typecheck
npm --prefix apps/web run lint
npm --prefix apps/web test
npm --prefix packages/sync-engine test
npm audit && npm --prefix apps/web audit
```

### د. Flutter Desktop & Mobile (عند توفر Flutter SDK في CI)
```bash
flutter analyze
dart test packages/muqtaren_print packages/muqtaren_updates packages/muqtaren_sync
osv-scanner scan --lockfile=apps/desktop/pubspec.lock --lockfile=apps/mobile/pubspec.lock
```

### هـ. CI/CD وSecrets وGotenberg
```bash
gitleaks detect --source . --no-banner --redact
actionlint .github/workflows/*.yml
zizmor .github/workflows/
# التحقق من عزل Gotenberg 8 داخل بيئة Staging Docker:
# محاولة تصيير HTML يحوي طلبًا لشبكة داخلية/خارجية والتأكد من فشله التام (JS disabled + deny-list + internal network)
```

---

## 3. قائمة بوابة الإنتاج النهائية (Mandatory Pre-GO Sign-Off Checklist)

لا يتغير القرار من **`NO-GO`** إلى **`GO`** إلا بتحقق **جميع** الشروط التالية معًا:
- [ ] إغلاق جميع الـ **9 ثغرات `Critical`** بالكامل مع اختبارات PHPUnit خضراء.
- [ ] إغلاق جميع الـ **8 ثغرات `High`** بالكامل (أو قبول مخاطر موثق رسميًا لحالات غير حرجة فقط — ولا يُقبل ذلك لثغرات العزل أو المالية).
- [ ] إغلاق بنود **`MO7I-NV-001`** (Nginx headers + `/storage/*` PHP/SVG blocking)، **`MO7I-NV-002`** (`.env` الإنتاجي + تدوير الحسابات الافتراضية + أسرار Webhooks)، و**`MO7I-NV-003`** (عزل PG/Redis/Gotenberg/Backups/SSH).
- [ ] إغلاق **`MO7I-NV-004`** (Branch protection + `environment: production` + توقيع وعزل `releases.muqtaren.com`) و**`MO7I-NV-005`** (اختبار التزامن على PG 18.7 + DAST + التحقق الحي من Gotenberg وNova/Saqr).
- [ ] التأكد من عدم وجود مجلد `security-audit/` ضمن ملفات Git المتتبَّعة قبل أي `git push`.
