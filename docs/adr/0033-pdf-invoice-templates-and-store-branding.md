# ADR-0033: Real PDF Printing Engine, Customizable Invoice Templates & Extended Store Branding

- **Status:** Proposed for review
- **Date:** 2026-12-28
- **Related Spec:** [SPEC-PDF-INVOICE-TEMPLATES-AND-STORE-SETTINGS.md](../SPEC-PDF-INVOICE-TEMPLATES-AND-STORE-SETTINGS.md)
- **Related Scope:** `apps/backend` (`StoreSettingsController`, `PublicStorefrontController`, `WhatsAppController`, `SalesController`, `PurchaseInvoiceController`, `PriceQuotationController`, `MaintenanceTicketController`, `ReportEngineController`), `apps/web` (`/admin/settings`, `/admin/settings/invoice-templates`, `/admin/pos`, `/admin/sales`, `/admin/purchases`, `/admin/quotations`, `/admin/reports`, Storefront legal/info pages)

---

## 1. Context (السياق)

كشف تحليل نظام الفواتير والطباعة والإعدادات الحالي عن عدة قيود معمارية تمنع التخصيص الاحترافي وإنتاج ملفات PDF موثوقة:

1. **الاعتماد على `window.print()` لصفحة المتصفح بدلاً من توليد ملفات PDF:**
   - في الويب (`apps/web`), يتم استدعاء `window.print()` مباشرة في شاشات نقطة البيع (`apps/web/src/app/admin/pos/page.tsx:2557`), المبيعات (`apps/web/src/app/admin/sales/page.tsx:472,752`), فواتير الوردية (`apps/web/src/app/admin/sales/shift-invoices/page.tsx:259,413`), المرتجعات (`apps/web/src/app/admin/sales/returns/page.tsx:471`), المشتريات (`apps/web/src/app/admin/purchases/invoices/page.tsx:299`), عروض الأسعار (`apps/web/src/app/admin/quotations/page.tsx:851`), والتقارير (`apps/web/src/app/admin/reports/reports-dashboard.tsx:190`).
   - قاعدة `@page { size: 80mm auto; margin: 4mm; }` العالمية في `apps/web/src/app/globals.css:325-329` تفرض مقاس `80mm` حتى عند طباعة مستندات `A4` والتقارير.
   - تقرير إغلاق الوردية فقط (`apps/web/src/app/admin/treasury/shift-closing/page.tsx:202-293`) يستخدم `iframe` معزول، لكنه ما زال يطبع HTML الصفحة لا ملف PDF.
2. **غياب محرك توليد PDF على الخادم وروابط واتساب معطلة:**
   - لا يحتوي `apps/backend/composer.json` على أي محرك PDF، مما يجعل الرابط المرسل في `WhatsAppController::sendInvoice` (`apps/backend/app/Http/Controllers/Api/WhatsAppController.php:364`) غير موجود فعلياً.
3. **انفصال إعدادات الطباعة والهوية عن المخرجات الفعلية:**
   - `paperSize` و`printerModel` في `apps/web/src/app/admin/settings/page.tsx:47-48` مخزنة في `localStorage` فقط ولا يقرأها أي مكون طباعة.
   - `receipt_footer` و`address` و`commercial_register` و`phone` محفوظة عبر `StoreSettingsController`, لكن `PosThermalReceipt` (`apps/web/src/components/pos/PosThermalReceipt.tsx:191-195`) يعرض تذييلاً ثابتاً ويتجاهلها.
4. **نقص بيانات الهوية والسياسات في `/admin/settings`:**
   - صفحات المتجر العام (`privacy/page.tsx`, `terms/page.tsx`, `return-policy/page.tsx`, `about/page.tsx`, `contact/page.tsx`) تعرض نصوصاً افتراضية ثابتة، كما لا توجد واجهة للمتجر لرفع شعاراته المتعددة (الرئيسي، الداكن، الحراري، الختم الرسمي، Favicon) أو إدارة سياساته القانونية ومعلومات التواصل وربطها بكل من المتجر والفواتير.

*(ملاحظة النطاق: يغطي هذا القرار والمرحلة الأولى منصتي **الويب (`apps/web`) والباك إند (`apps/backend`)** فقط، مع بقاء تكامل `packages/muqtaren_print` لنسخة الديسكتوب والموبايل في مرحلة لاحقة متوافقة مع نفس عقد الإعدادات والقوالب).*

---

## 2. Options Considered (الخيارات المدروسة)

### أ) محرك توليد الـ PDF على الخادم
1. **`barryvdh/laravel-dompdf` (DomPDF):**
   - **مرفوض:** دعمه للغة العربية RTL وتشكيل الحروف وCSS الحديث (`flex`, `grid`, الخطوط العربية الحديثة) ضعيف جداً ويسبب تقطعاً أو انقلاباً في النصوص والجداول.
2. **`mpdf/mpdf` (PHP خالص):**
   - **مقبول كبديل خفيف (Fallback Driver):** ممتاز في تشكيل العربية RTL وسريع دون اعتماديات خارجية، لكنه لا يدعم Flexbox/Grid/CSS الحديثة بدقة، مما يخلق فجوة بصرية بين المعاينة الحية في المتصفح والـ PDF النهائي عند السماح بتعديل HTML/CSS بحرية.
3. **Headless Chromium (عبر Gotenberg Sidecar أو Browsershot/Playwright) خلف واجهة `PdfRendererInterface` (المعتمد):**
   - **المعتمد كخيار رئيسي للمنصة على المدى الطويل:** ينتج ملفات PDF مطابقة 100% لمعاينة HTML/CSS الحديثة (Flexbox/Grid، خطوط عربية مثل Cairo / IBM Plex Sans Arabic، SVG QR & Barcodes، تباين حاد للطباعة الحرارية `58mm`/`80mm` وفواتير `A4`/`A5` متعددة الصفحات مع ترويسة وتذييل متكررين).
   - عزل المحرك خلف `PdfRendererInterface` يتيح استخدام **Gotenberg (أو Chromium daemon)** في الإنتاج على الـ VPS (مع إعادة استخدام نفس المتصفح لتقليل استهلاك الذاكرة)، وتوفير `MpdfRenderer` أو `MockPdfRenderer` في الاختبارات والبيئات التي لا يتوفر فيها Chromium.

### ب) مستوى محرر قوالب الفواتير (`/admin/settings/invoice-templates`)
1. **محرر سحب وإفلات حر بالكامل (Freeform Drag & Drop Canvas):**
   - **مرفوض:** معقد في الصيانة وعرضة لكسر تنسيق الجداول وتداخل النصوص عند تعدد الصفحات أو اختلاف مقاس الورق (`58mm` مقابل `A4`).
2. **محرر إعدادات مقيد فقط (Switches فقط بدون تخصيص متقدم):**
   - **مرفوض جزئياً:** يغطي 90% من الحالات بسرعة لكنه يقيّد التجار أو المطورين الذين يطلبون تخطيطاً خاصاً جداً.
3. **المحرر الهجين ذو الطبقتين (Schema-Driven Visual Customizer + Optional Safe Custom HTML/CSS) (المعتمد):**
   - **الطبقة الأساسية (للتاجر):** اختيار قالب جاهز (`classic`, `modern`, `compact`, `zatca_standard`) وتخصيص كل الأقسام والألوان والخطوط والورق والـ QR والشعار والختم والسياسات مع **معاينة حية (Live Preview)** في صفحة مخصصة مستقلة `/admin/settings/invoice-templates`.
   - **الطبقة المتقدمة (اختياري):** إمكانية تحويل نسخة من القالب إلى وضع **HTML/CSS مخصص** باستخدام متغيرات آمنة (`{{store.name}}`, `{{invoice.no}}`, `{{#items}}...{{/items}}`) بدون تنفيذ كود PHP عشوائي، وتمريرها لنفس محرك PDF.

### ج) معيار الـ QR Code على الفواتير
1. **رابط تحقق فقط** أو **ZATCA TLV فقط**.
2. **دعم ثنائي قابل للتبديل في كل قالب (المعتمد):**
   - `zatca_tlv`: ترميز TLV Base64 المتوافق مع المرحلة الأولى لهيئة الزكاة والضريبة والجمارك (اسم البائع، الرقم الضريبي، التاريخ ISO-8601، الإجمالي شامل الضريبة، قيمة الضريبة).
   - `invoice_url`: رابط التحقق الإلكتروني وعرض/تحميل الفاتورة كـ PDF.
   - `auto` / `none`: وضع تلقائي يختار ZATCA TLV عند توفر الرقم الضريبي، أو رابط الفاتورة عند عدم توفره، مع إمكانية الإيقاف من إعدادات القالب.

---

## 3. Decision (القرار المعماري)

1. **إنشاء صفحة مخصصة بالكامل لقوالب الفواتير والـ PDF (`/admin/settings/invoice-templates`):**
   - تدعم تعدد القوالب لكل متجر ولكل نوع مستند على حدة:
     - `pos_receipt` (إيصال كاشير حراري 80mm / 58mm)
     - `sales_invoice` (فاتورة مبيعات A4 / A5)
     - `sales_return` (إشعار دائن / مرتجع مبيعات)
     - `purchase_invoice` (فاتورة مشتريات)
     - `purchase_return` (مرتجع مشتريات)
     - `quotation` (عرض سعر)
     - `maintenance_receipt` (إيصال استلام/تسليم صيانة)
     - `z_report` (تقرير إغلاق الوردية)
     - `financial_report` (التقارير المالية والتحليلية)
   - يستطيع التاجر تعيين قالب افتراضي لكل نوع، واستنساخ القوالب، واختيار قالب بديل وقت الطباعة.

2. **بناء خدمة توليد PDF مركزية في Laravel (`apps/backend`):**
   - `DocumentDataBuilder`: توحيد جلب وبناء بيانات أي مستند + بيانات المتجر + الشعارات + الختم + السياسات + QR.
   - `InvoiceTemplateRenderer`: ترجمة `config_json` (أو `custom_html`/`custom_css` بعد التنقية) إلى مستند HTML مكتفٍ ذاتياً (مع تحميل الشعارات والخطوط محلياً لتفادي أخطاء الشبكة أثناء التصيير).
   - `PdfRendererInterface` (`GotenbergPdfRenderer` / `ChromiumPdfRenderer` كمحرك أساسي للإنتاج + `MpdfRenderer` كبديل fallback).
   - نقاط نهاية موحدة:
     - `GET /api/print/{documentType}/{id}/pdf` (توليد وبث ملف PDF حقيقي، مع `?template_id=` و`?download=1`، وتحديث `print_count`).
     - `GET /api/public/invoices/{token}.pdf` (رابط موقّع عام لتنزيل الفاتورة وحل رابط الواتساب المعطّل في `WhatsAppController`).

3. **استبدال جميع استدعاءات `window.print()` للصفحة في `apps/web`:**
   - إزالة طباعة DOM الصفحة بالكامل وتوجيه كل أزرار الطباعة إلى مكون موحد (`PdfActionBar` / `PdfPreviewModal` / `printPdfUrl`) يجلب ملف الـ PDF الحقيقي ويعرضه للتحميل أو الطباعة المباشرة لملف الـ PDF نفسه (عبر `Blob` داخل إطار `application/pdf` معزول).

4. **توسيع `/admin/settings` ليكون مركز الهوية والسياسات الكامل للمتجر:**
   - إعادة تصميم `/admin/settings` بتبويبات واضحة تشمل: الشعارات المتعددة والختم الرسمي، البيانات التجارية والضريبية، التواصل والسوشيال وساعات العمل، والسياسات القانونية (`privacy_policy`, `terms_conditions`, `return_policy`, `shipping_policy`, `warranty_policy`, `about_us`)، مع ربطها مباشرة بـ `PublicStorefrontController` وصفحات المتجر العام وقوالب الـ PDF.

---

## 4. Consequences (النتائج والآثار)

- **إيجابية:**
  - إنتاج ملفات PDF حقيقية موحدة الهوية عبر كل عمليات البيع والشراء وعروض الأسعار والصيانة والتقارير والواتساب.
  - القضاء التام على مشاكل مقاس `@page` العالمي وتداخل عناصر لوحة التحكم عند الطباعة.
  - تفعيل صفحات المتجر القانونية والتواصل والنبذة ببيانات التاجر الحقيقية بدلاً من النصوص الثابتة.
- **متطلبات تشغيلية (Ops / Deploy):**
  - إضافة خدمة **Gotenberg** (حاوية Docker خفيفة على `127.0.0.1:3001` أو Chromium مهيأ على الـ VPS في `deploy/`) وإضافة متغيرات البيئة `PDF_DRIVER=gotenberg|chromium|mpdf` و`GOTENBERG_URL` في `.env.example`.
  - تضمين الخطوط العربية (مثل `Cairo` / `IBM Plex Sans Arabic`) محلياً داخل `apps/backend/resources/fonts/` لضمان تصيير فوري بدون اعتماد على الإنترنت الخارجي.
- **توافقية:**
  - بقاء الحقول الحالية في `StoreSettingsController` (`currency`, `vat_rate`, `vat_mode`, `store_name`, `tax_number`, `commercial_register`, `address`, `phone`, `receipt_footer`) متوافقة عكسياً 100% مع تطبيقات Flutter (`packages/muqtaren_admin`, `packages/muqtaren_api`).
