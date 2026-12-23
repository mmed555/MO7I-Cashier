# ADR-0032: POS Performance Optimization & Cashier UX Architecture

- **Status:** Accepted
- **Date:** 2026-12-22
- **Related Scope:** `/admin/pos`, `AdminLayout`, `SaqrFloatingWidget`, `ProductController`, `ProductFamilyService`, `SalesController`, `CustomerController`

---

## 1. Context (السياق)

شاشة الكاشير (`/admin/pos`) هي الشاشة التشغيلية الأعلى استخداماً في المنظومة، وقد عانت من اختناقات واضحة في **الأداء** و**تجربة الاستخدام (UI/UX)**:

1. **اختناقات الخلفية (Backend):**
   - [`ProductController::index`](../../apps/backend/app/Http/Controllers/ProductController.php) كان يجلب كامل الكتالوج دفعة واحدة (`->get()`) متجاهلاً `per_page`، وينفذ استعلام `COUNT(*)` لكل صنف بلا SKU (`N+1`)، ويكرر إرسال أعضاء العائلات داخل `data` و`families[].members` مع استعلامات `Schema::hasTable` متكررة في [`ProductFamilyService`](../../apps/backend/app/Services/Catalog/ProductFamilyService.php).
   - [`SalesController::currentShift`](../../apps/backend/app/Http/Controllers/Api/SalesController.php) كان يسحب كامل فواتير ومرتجعات الوردية إلى PHP (`->get()`) بدلاً من التجميع في SQL.
   - [`CustomerController::index`](../../apps/backend/app/Http/Controllers/Api/CustomerController.php) كان ينفذ 5 استعلامات KPI وعلاقات غير مطلوبة لشاشة الكاشير.
2. **اختناقات الواجهة وتجربة الكاشير (Frontend & UX):**
   - [`AdminLayout`](../../apps/web/src/app/admin/layout.tsx) كان يفتح السايدبار افتراضياً ويُكرر طلب الوردية، بينما [`SaqrFloatingWidget`](../../apps/web/src/components/saqr/SaqrFloatingWidget.tsx) كان يحجب أزرار الدفع في الأسفل ويعيد رندر React على كل `mousemove`.
   - `apps/web/src/app/admin/pos/page.tsx` كان مكوناً ضخماً (3,379 سطراً) مع `useEffect` لاختصارات لوحة المفاتيح بدون dependency array، وبحث خطي `O(N)` للباركود، وتغيّر في الفلاتر بدون `useMemo`/`useDeferredValue`، وتحميل فوري لـ 200 صورة (`warmPosMediaCache`)، وغياب `AbortController` لـ `/promotions/evaluate`.
   - أكثر من 20 نافذة `alert()` / `confirm()` معطّلة، وغياب مبدّل نوع الفاتورة (`قطاعي`/`جملة`/`توصيل`)، وإدخال الكمية المباشر، والدفع المزدوج والآجل في واجهة التحصيل، وإرسال الدفع بـ `Enter`، وقالب الطباعة الحرارية `80mm`.

---

## 2. Options Considered (الخيارات المدروسة)

1. **إعادة بناء شاملة بنقطة نهاية POS منفصلة بالكامل:** مرفوض جزئياً لأن `/admin/products` وتطبيقات Flutter تعتمد على عقد `/api/products` و`/api/customers`؛ لذا يُفضَّل توسيع نفس نقاط النهاية بمعاملات اختيارية (`pos_compact=1`, `light=1`) متوافقة عكسياً.
2. **تحسين تدريجي داخل نفس الملف `pos/page.tsx`:** مرفوض لأن إبقاء 3,379 سطراً في ملف واحد يمنع العزل عبر `React.memo` ويُصعّب الاختبار والصيانة.
3. **الوضع المركّز + حمولة خفيفة + تفكيك معياري (المعتمد):** طي السايدبار وإخفاء صقر العائم على `/admin/pos`، وتفعيل `pos_compact=1` و`light=1` وتجميع SQL للوردية، وتفكيك واجهة الكاشير إلى مكونات `React.memo` ودوال نقية قابلة للاختبار في `pos-helpers.ts`.

---

## 3. Decision (القرار المعماري)

1. **وضع الكاشير المركّز في `AdminLayout` وتحسين `SaqrFloatingWidget`:**
   - طي `SidebarProvider` تلقائياً عند التواجد في `/admin/pos` مع إبقاء زر التبديل متاحاً، وإزالة حشو الهوامش الزائد، وإخفاء `<SaqrFloatingWidget />` على `/admin/pos` مع إبقاء زر صقر في الشريط العلوي.
   - استبدال `setLookAt` (`setState`) في `SaqrFloatingWidget` بتحريك DOM عبر `requestAnimationFrame` بدون أي إعادة رندر.
   - مشاركة حالة الوردية عبر حدث `casher:shift-changed` لمنع الطلب المكرر من `/admin/pos`.

2. **حمولة API خفيفة للـ POS (`pos_compact=1` و`light=1` وتجميع SQL):**
   - في `ProductController::index`: عند تمرير `pos_compact=1`، يُفعَّل الـ pagination عبر `per_page`، وتُستثنى منتجات العائلات من `data` المستقلة عند `group_by_family=1` لتُرسَل مرة واحدة داخل `families[].members`، ويُحسب تسلسل `PRD-XXXX` باستعلام واحد، وتُزال مصفوفات الصور الثانوية الزائدة.
   - في `SalesController::currentShift`: استبدال سحب الفواتير والمرتجعات باستعلامات SQL `SUM`/`COUNT` مباشرة.
   - في `CustomerController::index`: دعم `light=1` لتخطي استعلامات الـ KPI الخمسة وعلاقات `parent/subAccounts`.

3. **محرك POS وتجربة الكاشير السريعة (`pos-helpers.ts` + `components/pos/`):**
   - بناء فهارس `Map` (`O(1)`) في `buildBarcodeIndex` تغطي الباركود الأساسي وباركودات الوحدات والباركودات البديلة ورموز SKU وأعضاء العائلات، مع دعم باركود الميزان وبحث خادمي احتياطي مؤجل (`useDeferredValue` + `AbortController` على `?search=`).
   - تفكيك الصفحة إلى مكونات متخصصة (`PosTopBar`, `PosCatalogPanel`, `PosProductCard`, `PosFamilyCard`, `PosCartPanel`, `PosCartItemRow`, `PosPaymentModal`, `PosReceiptModal`, `PosThermalReceipt`, `PosModals`, `PosToastBanner`) مع `React.memo` و`content-visibility: auto` وعرض تدريجي (60 صنفاً/دفعة) وتأجيل `warmPosMediaCache` إلى `requestIdleCallback`.
   - استبدال كل `alert()` / `confirm()` بإشعارات Toast ونافذة تأكيد غير معطّلة، وحفظ السلة في `localStorage` بمفتاح معزول للمتجر والمستخدم.
   - تفعيل مبدّل نوع الفاتورة (`قطاعي`/`جملة`/`توصيل`) مع إعادة تسعير السلة تلقائياً، وإدخال الكمية المباشر، و`<form>` للدفع بزر `Enter`، والدفع المزدوج (`cash_amount` + `card_amount`) والآجل (`credit`) وفئات العملة الديناميكية، وقالب طباعة حراري `80mm` معزول عبر `hidden print:block`.

---

## 4. Consequences (النتائج والآثار)

- **إيجابية:**
  - تقليص حجم حمولة الكتالوج والعملاء والوردية وعدد استعلامات قاعدة البيانات بشكل حاد عند فتح الكاشير.
  - استجابة فورية للكتابة ومسح الباركود وتعديل الكميات بدون تجميد الواجهة أو إعادة رندر البطاقات.
  - دورة بيع كاملة بلوحة المفاتيح (`F2`/`F3`/`F4`/`Enter`/`Esc`) وطباعة حرارية `80mm` نظيفة متوافقة مع [`DESIGN.md`](../../DESIGN.md) والوضع الداكن.
- **توافقية:**
  - بقاء استجابات `/api/products` و`/api/customers` الافتراضية دون أي تغيير للمستهلكين الحاليين (`/admin/products` وتطبيقات Flutter).
  - معامل اختياري `pos_quick_pick=1` على `/api/products` يعيد الأصناف المتوفرة بلا باركود مسجّل لعرض **POS Quick Pick** الافتراضي في شاشة الكاشير.
  - الحفاظ على جميع أهداف الجولة الإرشادية `data-tour` الستة في [`tours.ts`](../../apps/web/src/lib/tours.ts).
