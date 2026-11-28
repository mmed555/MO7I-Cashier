# خطة: اشتراك باقة (تجربة مجانية) + Onboarding

**الحالة:** بانتظار موافقة التنفيذ  
**الفرع:** نفس Draft PR [#67](https://github.com/mmed555/MO7I-Cashier/pull/67) — `t3/muqtarin-cashier-rebranding-ui-fixes`  
**القرارات المحسومة:**

1. تجربة مجانية **بدون بطاقة** باستخدام `subscription_plans.trial_days` → إنشاء Tenant + Owner فوراً → دخول → معالج إعداد.
2. الدفع (Stripe/Paymob) **خارج هذه الخطة** — يبقى عبر webhook لاحقاً من داخل الحساب.
3. معالج الإعداد بعد أول دخول: (1) اسم المتجر + subdomain (2) العملة + VAT (3) تأكيد الفرع/المخزن الافتراضي (4) أول منتج اختياري → ثم `/admin` أو `/admin/pos`.

---

## الهدف

مسار تاجر جديد من الهبوط حتى متجر جاهز للعمل:

```mermaid
flowchart LR
  Landing[SaaSPricing CTA] -->|"?plan=slug"| Register["/register"]
  Register -->|POST signup/trial| Provision[TenantProvisioningService]
  Provision -->|token + user| LoginAuto[جلسة Sanctum]
  LoginAuto --> Onboarding["/onboarding"]
  Onboarding -->|store settings + optional product| Admin["/admin or /admin/pos"]
```

---

## المرحلة 1 — تسويق → نية اشتراك

- تحديث [`SaaSPricing.tsx`](../../apps/web/src/components/saas/SaaSPricing.tsx): أزرار الباقات → `/register?plan={slug}&cycle=monthly|yearly` (Enterprise يبقى «تواصل» أو نفس المسار مع ملاحظة).
- تحديث [`SaaSNavbar.tsx`](../../apps/web/src/components/saas/SaaSNavbar.tsx) / Hero: «ابدأ مجاناً» → `/register` (مع أو بدون plan).
- قراءة `plan` / `cycle` في صفحة التسجيل وعرض اسم الباقة ومدة التجربة.

---

## المرحلة 2 — API تسجيل تجربة ذاتي

ملف جديد تقريباً: `POST /api/auth/signup-trial` (عام، بدون auth) في [`AuthController`](../../apps/backend/app/Http/Controllers/AuthController.php) أو `SignupController`.

**المدخلات:** `owner_name`, `email`, `password`, `phone?`, `store_name`, `plan_slug` (أو `plan_id`), `billing_cycle?`, `currency?` (افتراضي SAR).

**السلوك:**

1. Validate فريدية الإيميل وslug المتجر (من `store_name`).
2. تحميل الباقة من `subscription_plans`؛ رفض غير النشطة.
3. استدعاء [`TenantProvisioningService::provision`](../../apps/backend/app/Services/TenantProvisioningService.php) مع:
   - `subscription_status: trialing`
   - `subscription_expires_at: now + plan.trial_days` (افتراضي 14 إن ناقص)
   - `is_demo: false` (تجربة حقيقية محدودة زمنياً وليست demo مشغّل)
   - `owner_password` من النموذج (لا عشوائي)
   - `currency` اختياري؛ `vat_rate`/`vat_mode` من `VatCalculator::defaultsForCurrency` إن وُجدت أعمدة
4. إنشاء Sanctum token للمالك وإرجاع: `{ token, user, tenant, trial_ends_at, onboarding_required: true }`.
5. Feature test: signup → tenant trialing → login me → cashier لا يمر من هذا المسار.

**خارج النطاق هنا:** OTP إلزامي عند التسجيل (يمكن الإبقاء على تبويب UI لاحقاً؛ MVP بالإيميل + كلمة المرور).

---

## المرحلة 3 — واجهة `/register`

إعادة بناء [`apps/web/src/app/register/page.tsx`](../../apps/web/src/app/register/page.tsx):

- نموذج يعمل: اسم المالك، إيميل، كلمة مرور، اسم المتجر، الباقة (من query أو اختيار).
- استدعاء `signup-trial` → حفظ التوكن بنفس آلية login → توجيه إلى `/onboarding`.
- رسائل خطأ عربية (إيميل مكرر، slug مأخوذ، باقة غير موجودة).

---

## المرحلة 4 — معالج `/onboarding`

مسارات جديدة تحت `apps/web/src/app/onboarding/`:

| خطوة | ماذا يُحفظ |
|------|------------|
| 1. المتجر | `PATCH /api/store/settings` أو endpoint onboarding يحدّث `tenants.name` + `subdomain`/`slug` إن مسموح |
| 2. الضريبة والعملة | `currency`, `vat_rate`, `vat_mode` عبر StoreSettings الموجود |
| 3. الفرع/المخزن | عرض ما أنشأه Provisioning (قراءة فقط + تسمية اختيارية إن وُجد API) |
| 4. أول منتج | `POST /api/products` اختياري مع تخطي |
| إنهاء | ضبط `tenants.onboarding_completed_at` (migration) → `/admin` |

**حراسة:** إن لم يكتمل onboarding، إعادة توجيه من `/admin` layout إلى `/onboarding` (ما عدا مسارات onboarding نفسها). الكاشير لا يمر بالمعالج.

**Backend:** migration `onboarding_completed_at` على `tenants` + `PATCH /api/store/onboarding` أو توسيع settings.

---

## المرحلة 5 — توثيق وتحقق

- تحديث [`GLOSSARY.md`](../../GLOSSARY.md): `TrialSignup`, `OnboardingWizard`.
- ADR قصير إن لزم: تجربة بلا بطاقة vs webhook مدفوع.
- `npm run typecheck` / PHPUnit لـ signup + onboarding.
- تحديث PM2 بعد الدفع (كما طلب سابقاً).
- تحديث وصف Draft PR #67.

---

## خارج النطاق (صريح)

- Stripe Checkout / Paymob من الهبوط
- OTP إلزامي عند التسجيل
- تفعيل PIN للكاشير
- استيراد CSV للمنتجات
- تغيير كلمات مرور الديمو الحالية

---

## معايير القبول

- [ ] من الهبوط اختيار Growth → `/register?plan=growth` يعرض الباقة ومدة التجربة
- [ ] إكمال النموذج ينشئ tenant بحالة `trialing` وتاريخ انتهاء = الآن + `trial_days`
- [ ] المستخدم يدخل مباشرة لمعالج الإعداد ثم يصل `/admin` بعد الإكمال/التخطي المنطقي
- [ ] لا أرقام وهمية في مسار الاشتراك؛ الباقة من `GET /api/public/plans`
- [ ] اختبار Feature أخضر لمسار signup-trial
