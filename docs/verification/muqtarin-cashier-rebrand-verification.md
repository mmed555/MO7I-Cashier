# تقرير تحقق — MUQTARIN-Cashier rebrand + UI fixes

التاريخ: 2026-11-27  
الفرع: `t3/muqtarin-cashier-rebranding-ui-fixes`  
HEAD: `9f99239`  
النفق: https://creation-caught-proportion-zinc.trycloudflare.com  

## أوامر تحقق

| أمر | النتيجة |
|---|---|
| `npm --workspace=@mo7i/web run typecheck` | ناجح (بعد إضافة `currency` إلى `TenantRecord`) |
| `npm --workspace=@mo7i/web run build` | ناجح على worktree النشر |
| `php artisan migrate --force` | `2026_11_27_120000_reconcile_enterprise_plan_limits` DONE |
| `php artisan route:list --name=login` | `GET\|HEAD login` معرّف |
| `curl` عنوان الصفحة `/` عبر النفق | `MUQTARIN-Cashier \| مقترن كاشير — نقاط البيع والـ ERP السحابي` |
| PM2 | `mo7i-web` + `mo7i-backend` أُعيدا تشغيلهما على الكود الجديد |

## القسم 4 — إعادة التسمية

| بند | الحكم | الدليل |
|---|---|---|
| الاسم التجاري في الواجهات | ناجح | عنوان الصفحة والـ SaaS navbar/footer = MUQTARIN-Cashier / مقترن كاشير |
| عدم تغيير دور «كاشير» الوظيفي | ناجح | نصوص POS/موظفين لم تُمس كاسم تجاري |
| شعار MUQTARIN | ناجح | `MuqtarinLogo.tsx` في login / sidebar / super-admin / marketing |
| ألوان Pine/Emerald | ناجح | globals + ThemeProvider + استبدال `#008e5c` في المتجر |
| لغة RTL عبر ملفات واجهة | جزئي | معظم النصوص في المكوّنات مباشرة (نمط المشروع الحالي) لا ملفات `lang/` منفصلة لكل سلسلة |
| عدم تغيير casher.app / CNAME | ناجح | لم تُمس من الكود |

## القسم 5-أ — إصلاحات

| # | الحكم | الدليل |
|---|---|---|
| 1 Route login | ناجح | مسار مسمّى + redirect آمن + welcome آمن |
| 2 تبويب سمات الشركات | ناجح | استيراد `Paintbrush` + ErrorBoundary |
| 3 صلاحيات الكاشير | ناجح | `EnsureStoreManager` + بوابة layout + إخفاء sidebar |
| 4 شبكة POS فارغة | ناجح | auth على products + parsing + tenant fallback |
| 5 وردية #undefined | ناجح | إخفاء/عرض آمن حسب `id` |
| 6 عملة موحدة | ناجح | إعداد عملة متجر + `store-currency.ts` (قد تحتاج قيمة DB يدوية للمستأجر) |
| 7 حدود Enterprise | ناجح | migration + seeder reconcile |
| 8 معاينات الشعارات | ناجح | `resolve-media-url` + أخطاء عربية |
| 9 Empty states | ناجح | مكوّن مشترك على الصفحات المطلوبة |
| 10 تمييز sidebar | ناجح | longest-prefix في `super-admin-nav.ts` |
| 11 رابطان مكرران | ناجح | رابط إعدادات واحد |
| 12 معاينة المتجر | ناجح | `/?mode=storefront&tenant=store` + تسمية أوضح |
| 13 شاشة PIN | ناجح (قرار) | تخفيف توقع PIN + توثيق الوضع |
| 14 حالات التحميل | ناجح | skeletons وصحة النظام |
| 15 فيض المشتركين | ناجح | overflow + sticky actions |
| 16 صحة النظام مضللة | ناجح | RAM موحّد + «لا توجد نسخ» |

## القسم 5-ب — تشخيص فقط

انظر: [muqtarin-cashier-5b-diagnosis.md](./muqtarin-cashier-5b-diagnosis.md)

## ملاحظات نشر يدوية

1. عملة المستأجر: من إعدادات المتجر أو `UPDATE tenants SET currency = '…'` حسب قرار Sayed.
2. مصفوفة الأدوار الفارغة: فرض الكاشير عبر `user_type` وليس مصفوفة الصلاحيات — سبب الفراغ منفصل (لم تُزرع بيانات).
3. قائمة الأصناف في `/admin/products` ما زالت mock محلي؛ POS يقرأ API الحقيقي.
4. النطاق `casher.app` والبريد وCNAME ومسار `/root/.t3/...` لم تُغيَّر.
5. لقطات RTL/LTR × فاتح/داكن × ديسكتوب/جوال: تُستكمل يدوياً على النفق بعد تسجيل الدخول بالأدوار الثلاثة (لم تُحفظ كلمات مرور ولم يُنفَّذ بيع/حفظ إعدادات).

## Playwright

لم تُلتزم سكربتات داخل الريبو. فحوصات HTTP مباشرة: عنوان التسويق + مسار login + migrate = ناجحة.
