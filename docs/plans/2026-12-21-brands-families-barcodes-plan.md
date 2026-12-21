# خطة تنفيذ: العلامات التجارية وعائلات المنتجات وسجل الباركود ومحرك المخزون الموحد

- **ADR المرجعي:** [ADR-0031](../adr/0031-brands-product-families-and-barcode-registry.md)
- **النطاق الحالي:** Backend (`apps/backend`) + Web (`apps/web`) فقط.
- **مؤجّل:** تطبيقات Flutter (`packages/muqtaren_admin`, `packages/muqtaren_api`, `packages/muqtaren_pos`) والكرتونة المشكلة (`product_bundles`).

---

## المرحلة 1 — تثبيت المخزون ومنع الانحراف (Stock Ledger Root Fix)
1. **Migration:** إضافة `product_unit_id` (nullable FK) + `base_quantity` (`decimal(14,4)`) + توحيد `conversion_factor` (`decimal(14,4)`) على:
   - `sales_invoice_items`
   - `sales_return_items`
   - `purchase_invoice_items`
   - `purchase_return_items`
2. **Service:** إنشاء `App\Services\Inventory\InventoryLedgerService` (مصدر وحيد للحقيقة لـ `lockForUpdate()` + `products.stock_quantity` + `warehouse_inventory.quantity` + `StockTransaction`).
3. **Refactors:** توجيه عمليات البيع، الإلغاء، المرتجع، **إلغاء المرتجع (`voidReturn`)** في `SalesController` (ثم المشتريات) عبر `InventoryLedgerService`.
4. **اختبارات Feature:** بيع كرتونة (`factor=24`) → مرتجع كرتونة → إلغاء المرتجع → التحقق إن الرصيد يرجع تماماً بالـ `24` كيس وليس `1`.

---

## المرحلة 2 — العلامات التجارية (`brands`) وسجل الباركود (`product_barcodes`)
1. **Migration `brands`:** الجدول + `UNIQUE (tenant_id, slug)` + `brand_id` على `products` + نقل/توحيد قيم `products.brand` القديمة بأمان.
2. **Migration `product_barcodes`:** الجدول + `UNIQUE (tenant_id, barcode)` + نقل الباركودات الحالية من `product_units` مع تقرير بأي تكرارات قديمة إن وجدت بدون حذف صامت.
3. **Backend API:**
   - CRUD للعلامات التجارية: `GET/POST/PUT/DELETE /api/brands` + `logo_url`.
   - Validation + Endpoint فحص فورية لتفرد الباركود: `GET /api/barcodes/check?barcode=...`.
   - تحديث `SalesController::lookupBarcode` و`ProductController` للبحث عبر `product_barcodes` أولاً.
4. **Web UI (`apps/web`):**
   - صفحة إدارة العلامات التجارية `/admin/products/brands` (بحث، لوجو، عدد الأصناف، تفعيل/تعطيل، ترتيب).
   - استبدال حقل النص الحر `brand` في [new/page.tsx](../../apps/web/src/app/admin/products/new/page.tsx) و`[id]/edit/page.tsx` بـ Combobox مع زر **«+ إضافة شركة سريعة»**.
   - إدارة باركودات متعددة لكل وحدة داخل جدول الوحدات مع تحذير فوري لو الباركود مكرر.
   - فلتر البراند في قائمة المنتجات، POS، والمتجر الإلكتروني.
5. **اختبارات:** منع تكرار الباركود داخل نفس التينانت، السماح بنفس الباركود لتينانت مختلف، قبول باركود قديم وجديد لنفس الوحدة، وتوحيد البراندات القديمة.

---

## المرحلة 3 — عائلات المنتجات والخصائص (`product_families` + Attributes Matrix)
1. **Migrations:**
   - `product_families`
   - `product_attributes`
   - `product_attribute_values`
   - `product_family_attributes`
   - `product_attribute_value_assignments` (`UNIQUE (product_id, attribute_id)`)
   - إضافة `product_family_id` + `variant_signature` (`UNIQUE (tenant_id, product_family_id, variant_signature)`) على `products`.
2. **Backend API:**
   - CRUD للخصائص وقيمها: `/api/product-attributes`.
   - CRUD لعائلات المنتجات وتوليد المصفوفة ذرياً (Transaction): `/api/product-families`.
   - تعديل الأسعار الجماعي حسب قيمة خاصية (مثلاً `الحجم = 50جم`): `POST /api/product-families/{id}/bulk-price`.
   - تحديث `ProductController@index` و`PublicStorefrontController` لدعم التجميع بالعائلة مع إبقاء كل SKU قابل للبيع/الجرد بشكل مستقل.
3. **Web UI (`apps/web`):**
   - في إضافة المنتج: خيار **«منتج بعائلة / خيارات (أطعم، أحجام)»** بمعالج من 4 خطوات:
     1. بيانات العائلة (`الاسم`, `القسم`, `البراند`, `الصور العامة`).
     2. اختيار/إضافة المحاور (`الطعم`, `الحجم`).
     3. قواعد تسعير وتعبئة سريعة بالحجم (مثلاً `50جم` = `10 ج`، كرتونة `24` = `220 ج`).
     4. جدول المصفوفة بوضع **السكانر السريع (Auto-Advance)** لإدخال باركود الكيس وباركود الكرتونة + تحقق تفرد فوري.
   - في قائمة المنتجات (`/admin/products`): عرض العائلة كصف واحد قابل للفرد (Accordion) مع زر **«تعديل أسعار جماعي بالحجم»**.
   - في الكاشير (POS):
     - السكانر يضيف المتغير + الوحدة مباشرة بدون أي نافذة.
     - الضغط باللمس على كارت العائلة يفتح Drawer اختيار سريع (`طعم` × `حجم` × `كيس/كرتونة`).
   - في المتجر الإلكتروني: صفحة منتج واحدة للعائلة مع أزرار اختيار الطعم + الحجم + الوحدة وتحديث السعر والرصيد والصورة ديناميكياً.
4. **اختبارات:** منع تكرار `(جبنة × 50جم)` داخل نفس العائلة، التسعير الجماعي لا يؤثر على أحجام أو عائلات أخرى، والتأكد من دقة الرصيد عبر البيع واللمس والسكانر.
