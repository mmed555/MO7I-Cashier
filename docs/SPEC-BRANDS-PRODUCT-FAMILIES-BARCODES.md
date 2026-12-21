# Spec: First-Class Brands, Product Families, Barcode Registry & Unified Stock Ledger

- **Status:** Approved for implementation planning
- **Date:** 2026-12-21
- **ADR:** [ADR-0031](./adr/0031-brands-product-families-and-barcode-registry.md) (extends [ADR-0016](./adr/0016-product-units-and-per-unit-media.md))
- **Plan:** [2026-12-21-brands-families-barcodes-plan.md](./plans/2026-12-21-brands-families-barcodes-plan.md)
- **Domain Glossary:** [GLOSSARY.md](../GLOSSARY.md)

---

## Problem Statement

Supermarket and FMCG merchants running **MUQTAREN Cashier** manage multi-brand, multi-flavor, multi-size products packaged in multiple units — for example, **شيبسي تايجر** and **شيبسي بيج شيبس**, where each `(طعم × حجم)` has its own price, stock balance, bag barcode, and carton barcode. Today the codebase has four concrete structural gaps:

1. **Unconstrained free-text `brand`:** `products.brand` is a free-text string (`apps/backend/app/Http/Controllers/ProductController.php:253`, `apps/web/src/app/admin/products/new/page.tsx:581`). Spelling/whitespace drift splits one company (`تايجر` vs `تايجر ` vs `Tiger`) into separate filter entries and blocks logos and brand management.
2. **No `ProductFamily` / variant grouping:** `product_units` share one `products.stock_quantity` via `factor` ([ADR-0016](./adr/0016-product-units-and-per-unit-media.md)), so flavors and sizes cannot be stored as units. Without a grouping layer, 8 flavors × 3 sizes flatten into 24 separate catalog/storefront rows and require manual price updates one SKU at a time.
3. **Unenforced barcode uniqueness & single barcode per unit:** Neither `products.barcode` nor `product_units.barcode` carries a tenant-scoped `UNIQUE` constraint (`ProductController.php:278`). Duplicate barcodes cause ambiguous scanner hits, and a unit cannot hold both an old and new manufacturer barcode during packaging transitions.
4. **Fragmented stock mutations & missing unit-conversion persistence:** Stock is mutated directly in 7 separate callsites across controllers (`SalesController.php:804,879,937`, `PublicStorefrontController.php:413`, `PurchaseInvoiceController.php:347`, `PurchaseReturnController.php:235`, `SyncController.php:242`). Specifically:
   - `sales_invoice_items` stores `conversion_factor` as `decimal(8,3)` with no `product_unit_id` or `base_quantity` (`2026_09_18_000001_create_sales_module_tables.php:69-88`).
   - `sales_return_items` lacks `product_unit_id`, `conversion_factor`, and `base_quantity` (`2026_09_18_000001_create_sales_module_tables.php:125-136`). `SalesController::voidReturn` (`SalesController.php:804`) decrements raw `$item->quantity`, causing a 24× stock error when voiding a carton return.
   - `purchase_invoice_items` and `purchase_return_items` store `unit_factor` (`decimal(10,4)`) without `product_unit_id` or `base_quantity` (`2026_09_26_000001_create_suppliers_and_purchasing_management_tables.php:70-130`).
   - `SyncController.php:242` decrements raw `$quantity` without multiplying by `conversion_factor` when offline sales involve carton/pack units.
   - `PurchaseInvoiceController.php:311` rounds `$baseQty` to 2 decimals while `product_units.factor` is `decimal(14,4)`.

---

## Solution

Deliver a permanent, normalized catalog and inventory ledger upgrade across **Laravel (`apps/backend`)** and **Next.js (`apps/web`)**:

1. **Unified Stock Ledger (`InventoryLedgerService`):** Standardize `product_unit_id`, `conversion_factor` (`decimal(14,4)`), and `base_quantity` (`decimal(14,4)`) across sales, sales-return, purchase, and purchase-return item tables, and route all 7 stock mutation callsites through one transactional service using `lockForUpdate()`.
2. **First-Class `Brand` entity:** Add tenant-scoped `brands` table with logo, slug, ordering, and active state; link `brand_id` on `products` and `product_families`; backfill existing `products.brand` strings safely; ship `/admin/products/brands`, searchable Combobox + quick-add inside forms, and brand filters across Admin, POS, and Storefront.
3. **Tenant-Unique `ProductBarcode` registry:** Add `product_barcodes` table with DB-enforced `UNIQUE (tenant_id, barcode)`, supporting multiple barcodes per `product_unit_id` (`manufacturer | carton | internal | alias`), instant duplicate check endpoint, and single-index scanner lookup.
4. **Normalized `ProductFamily` + `ProductAttribute` matrix:** Keep `products` strictly pure sellable SKUs (zero fake parent rows, zero breaking changes to 12+ downstream tables). Add `product_families`, `product_attributes`, `product_attribute_values`, `product_family_attributes`, and `product_attribute_value_assignments`, enforcing `UNIQUE (tenant_id, product_family_id, variant_signature)`.
5. **Fast Retail UX + Bulk Pricing:** Add a 4-step family creation wizard with attribute-based pricing rules (e.g., all `50جم` items), scanner-first auto-advance barcode entry, collapsible family rows in Admin Products, a bulk-price-by-attribute action, fast POS touch picker (while keeping barcode scan zero-modal), and a unified Storefront family page.

---

## User Stories

1. As a **Store Manager**, I want to manage `Brand` records (`تايجر`, `بيج شيبس`) with logos and slugs under `/admin/products/brands` and pick or quick-create them inside product forms, so that company names stay consistent and filterable across Admin, POS, and Storefront.
2. As a **Store Manager**, I want to create a `ProductFamily` (e.g., `شيبسي تايجر`) by defining axes (`الطعم`, `الحجم`), applying pricing and carton rules per size (`50جم` → bag `10`, carton of `24` → `220`), and scanning each bag and carton barcode in sequence with auto-advance, so that adding 24 SKUs takes under a minute instead of 24 separate forms.
3. As a **Store Manager**, I want to update prices for all SKUs matching a specific attribute value inside a `ProductFamily` (e.g., raise `50جم` across every flavor at once) in one atomic action, without affecting other sizes or families.
4. As a **Store Manager**, I want the database to reject duplicate barcodes within my `Tenant` (across all products, variants, and cartons) while letting me attach an extra transition barcode (`alias`) to the same unit when a manufacturer changes packaging.
5. As a **Store Manager**, I want two different `Tenant`s to be able to carry the same manufacturer barcode (e.g., Tiger Chips EAN-13) without colliding across tenants.
6. As a **Cashier**, I want scanning either a bag barcode or a carton barcode in POS to immediately add the exact SKU, unit, price, and image to the cart with zero modal interruption.
7. As a **Cashier**, I want tapping a `ProductFamily` card on the POS touch grid to open a fast RTL selector (`الطعم` × `الحجم` × `كيس/كرتونة`) showing live pack stock (`stock_quantity / factor`).
8. As a **Store Manager**, I want selling, returning, voiding a return, purchasing, or syncing a carton to always move exact `BaseQuantity = quantity * conversion_factor` in both `products.stock_quantity` and `warehouse_inventory.quantity`, so that stock never drifts.
9. As a **Storefront Customer**, I want to browse `شيبسي تايجر` as one product card, filter the catalog by `Brand` (`تايجر` vs `بيج شيبس`), and switch flavor, size, and unit (`كيس` / `كرتونة`) on one product page with live price, stock, and image updates.
10. As a **Store Manager**, I want legacy standalone products (without flavors or sizes) and existing API consumers to keep working untouched with `product_family_id = null` and mirrored primary `barcode` / `brand` fields.

---

## Database Schema

All new tables include `tenant_id` (FK `tenants`, `cascadeOnDelete`) and apply `BelongsToTenant` / `TenantScope`.

### 1. Stock Conversion Alignment (Existing Tables)

| Table | Column Changes |
|---|---|
| `sales_invoice_items` | Add `product_unit_id` (nullable FK `product_units`, `nullOnDelete`), widen `conversion_factor` to `decimal(14,4) default 1`, add `base_quantity` (`decimal(14,4) default 0`). |
| `sales_return_items` | Add `product_unit_id` (nullable FK `product_units`, `nullOnDelete`), `conversion_factor` (`decimal(14,4) default 1`), `base_quantity` (`decimal(14,4) default 0`). |
| `purchase_invoice_items` | Add `product_unit_id` (nullable FK `product_units`, `nullOnDelete`), add `conversion_factor` (`decimal(14,4) default 1`, backfilled from `unit_factor`), add `base_quantity` (`decimal(14,4) default 0`). |
| `purchase_return_items` | Add `product_unit_id` (nullable FK `product_units`, `nullOnDelete`), add `conversion_factor` (`decimal(14,4) default 1`, backfilled from `unit_factor`), add `base_quantity` (`decimal(14,4) default 0`). |

*Note:* Keep `unit_factor` readable on purchase item tables during transition, synced with `conversion_factor`. Backfill `base_quantity = round(quantity * conversion_factor, 4)` for existing rows.

### 2. `brands`

| Column | Type | Notes |
|---|---|---|
| `id` | `bigIncrements` | PK |
| `tenant_id` | `foreignId` | FK `tenants` (`cascadeOnDelete`) |
| `name` | `string(120)` | Display name (e.g., `تايجر`) |
| `name_en` | `string(120)` nullable | Optional English name (e.g., `Tiger`) |
| `slug` | `string(140)` | Normalized slug |
| `logo_url` | `string(1000)` nullable | Uploaded via `/api/media/upload` |
| `sort_order` | `integer` default `0` | Display ordering |
| `is_active` | `boolean` default `true` | Soft visibility toggle |
| `timestamps` | | |

- **Constraints:** `UNIQUE (tenant_id, slug)`, `INDEX (tenant_id, is_active, sort_order)`, `INDEX (tenant_id, name)`.
- **Link on `products`:** add nullable `brand_id` (FK `brands`, `nullOnDelete`), indexed `(tenant_id, brand_id)`.
- **Data backfill:** normalize existing `products.brand` (trim + collapse spaces + case-fold comparison), create one `brands` row per unique normalized brand per tenant, set `products.brand_id`. Keep `products.brand` synced on writes for read compatibility.

### 3. `product_barcodes`

| Column | Type | Notes |
|---|---|---|
| `id` | `bigIncrements` | PK |
| `tenant_id` | `foreignId` | FK `tenants` (`cascadeOnDelete`) |
| `product_unit_id` | `foreignId` | FK `product_units` (`cascadeOnDelete`) |
| `barcode` | `string(100)` | Trimmed exact code |
| `type` | `string(24)` default `'manufacturer'` | `manufacturer \| carton \| internal \| alias` |
| `is_primary` | `boolean` default `false` | Primary barcode mirrored to `product_units.barcode` |
| `timestamps` | | |

- **Constraints:** `UNIQUE (tenant_id, barcode)`, `INDEX (tenant_id, product_unit_id, is_primary)`.
- **Data backfill & duplicate safety:** For each tenant, trim barcodes from `product_units.barcode` (and any orphaned `products.barcode` after ensuring a default base unit exists). Insert the first occurrence as `is_primary = true`. Never silently drop collisions — emit colliding `(tenant_id, product_id, product_unit_id, barcode)` rows to a structured migration log/report table (`barcode_backfill_conflicts`) or console summary so merchants can resolve them explicitly.

### 4. `product_families` & Attributes

**`product_families`:**
- `id`, `tenant_id`, `name` (`string(200)`), `name_en` (`string(200)` nullable), `slug` (`string(220)`), `description` (`text` nullable)
- `category_id` (nullable FK `product_categories`, `nullOnDelete`)
- `brand_id` (nullable FK `brands`, `nullOnDelete`)
- `primary_image_url` (`string(1000)` nullable)
- `is_taxable` (`boolean` default `true`), `show_in_store` (`boolean` default `true`), `is_active` (`boolean` default `true`)
- `timestamps`
- Constraints: `UNIQUE (tenant_id, slug)`, `INDEX (tenant_id, brand_id)`, `INDEX (tenant_id, category_id)`.

**`product_attributes`:**
- `id`, `tenant_id`, `name` (`string(100)`, e.g., `الطعم`), `code` (`string(60)`, e.g., `flavor`), `sort_order` (`integer` default `0`), `timestamps`
- Constraints: `UNIQUE (tenant_id, code)`.

**`product_attribute_values`:**
- `id`, `tenant_id`, `attribute_id` (FK `product_attributes`, `cascadeOnDelete`), `value` (`string(100)`, e.g., `جبنة متبلة`), `color_hex` (`string(16)` nullable), `sort_order` (`integer` default `0`), `timestamps`
- Constraints: `UNIQUE (tenant_id, attribute_id, value)`.

**`product_family_attributes`:**
- `id`, `tenant_id`, `product_family_id` (FK `product_families`, `cascadeOnDelete`), `attribute_id` (FK `product_attributes`, `cascadeOnDelete`), `sort_order` (`integer` default `0`)
- Constraints: `UNIQUE (product_family_id, attribute_id)`.

**`product_attribute_value_assignments`:**
- `id`, `tenant_id`, `product_id` (FK `products`, `cascadeOnDelete`), `attribute_id` (FK `product_attributes`, `cascadeOnDelete`), `attribute_value_id` (FK `product_attribute_values`, `cascadeOnDelete`)
- Constraints: `UNIQUE (product_id, attribute_id)`, `INDEX (tenant_id, attribute_value_id)`.

**Additions on `products` (keeps `products` 100% pure sellable SKUs):**
- `product_family_id` (nullable FK `product_families`, `nullOnDelete`)
- `variant_signature` (`string(255)` nullable) — canonical sorted `"{attr_id}:{val_id}|..."` string computed server-side
- Constraints: `UNIQUE (tenant_id, product_family_id, variant_signature)` (NULLs remain unrestricted for standalone products in MySQL/PostgreSQL/SQLite).

---

## Service Architecture

### `App\Services\Inventory\InventoryLedgerService`
Single source of truth for all stock movements. Signature concept:
```php
applyMovement(
    int $tenantId,
    int $productId,
    ?Warehouse $warehouse,
    float $quantity,           // positive magnitude in sold/purchased unit
    float $conversionFactor,   // >= 0.0001
    string $direction,         // 'in' | 'out'
    string $referenceType,     // 'sale' | 'sale_void' | 'sales_return' | 'sales_return_void' | 'purchase' | 'purchase_return' | 'sync_sale' | 'storefront_order' | 'adjustment' | 'transfer'
    int $referenceId,
    ?string $notes = null,
    ?int $userId = null,
    bool $allowNegative = false, // true for optimistic POS/offline sync sales
): StockMovementResult
```
- Executes inside an active DB transaction (or opens one) with `lockForUpdate()` on `Product` and `WarehouseInventory`.
- Computes `$baseQty = round($quantity * max(0.0001, $conversionFactor), 4)`.
- Updates `products.stock_quantity` and `warehouse_inventory.quantity` identically (no silent mismatch).
- Writes one `StockTransaction` with `balance_after` and exact `$baseQty`.
- **Callsites refactored to call `InventoryLedgerService`:**
  1. `SalesController.php:804` (`voidReturn` — **fixes raw quantity bug**)
  2. `SalesController.php:879` (`decrementStockForSaleItem`)
  3. `SalesController.php:937` (`incrementStockForAdjustment`)
  4. `PublicStorefrontController.php:413`
  5. `PurchaseInvoiceController.php:347`
  6. `PurchaseReturnController.php:235`
  7. `SyncController.php:242`

### `App\Services\Catalog\ProductBarcodeService`
- `resolveByCode(int $tenantId, string $code): ?ProductUnit` — single indexed lookup in `product_barcodes` (eager-loading `product.units`, `product.images`, `product.brand`, `product.family`).
- `isAvailable(int $tenantId, string $barcode, ?int $ignoreBarcodeId = null, ?int $ignoreUnitId = null): array` — returns `{ available, conflict? }`.
- `syncUnitBarcodes(int $tenantId, ProductUnit $unit, array $barcodes): ProductUnit` — maintains exactly one `is_primary = true` barcode per unit (when any barcode exists) and mirrors it to `product_units.barcode` (and `products.barcode` for the default sale unit).

### `App\Services\Catalog\ProductFamilyService`
- `createOrSyncFamilyWithSkus(...)` — transactional creation/update of `product_families`, axis links, generated member `products` (with computed `variant_signature` and uniform display name `"{family_name} - {val1} - {val2}"`), per-SKU `product_units`, and `product_barcodes`.
- `bulkUpdatePricesByAttributeValue(int $tenantId, ProductFamily $family, int $attributeValueId, array $unitRules): array` — updates prices across all family SKUs matching that attribute value (e.g., `الحجم = 50جم`) and returns updated SKU/unit counts inside a single DB transaction.

---

## API Contracts

All tenant endpoints enforce Sanctum auth, `TenantScope`, and existing RBAC action permissions (read endpoints match existing `/api/products` conventions).

### Brands
- `GET /api/brands` — list tenant brands (supports `?search=`, `?active_only=1`, includes `products_count` and `families_count`).
- `POST /api/brands` — create brand (`name`, `name_en?`, `logo_url?`, `sort_order?`, `is_active?`); auto-generates unique slug per tenant.
- `PUT /api/brands/{id}` — update brand and mirror updated name to linked `products.brand`.
- `DELETE /api/brands/{id}` — delete only if unreferenced (or unlink via `nullOnDelete` with explicit `409 Conflict` guard unless `?force=1`).

### Barcodes
- `GET /api/barcodes/check?barcode=...&ignore_unit_id=...` — real-time uniqueness check returning `{ available: bool, conflict?: { product_id, product_name, unit_name, barcode_type } }`.
- `POST /api/products/{id}/units/{unitId}/barcodes` — attach additional barcode (`barcode`, `type`, `is_primary?`); returns `422` on tenant duplicate.
- `DELETE /api/barcodes/{id}` — detach barcode (promotes next remaining barcode to `is_primary` if primary was removed).
- `GET /api/sales/price-check/{barcode}` (existing) — resolves via `ProductBarcodeService::resolveByCode()` first, keeping existing response shape plus `matched_barcode`, `brand_id`, `brand`, and `product_family_id`.

### Product Attributes
- `GET /api/product-attributes` — list tenant attributes with eager-loaded `values`.
- `POST /api/product-attributes` — create attribute + optional initial `values`.
- `POST /api/product-attributes/{id}/values` — append value (`value`, `color_hex?`, `sort_order?`).
- `PUT /api/product-attributes/{id}` / `PUT /api/product-attributes/values/{valueId}` — update labels/order/color.

### Product Families
- `GET /api/product-families` — paginated list with brand, category, axes, member SKU count, aggregated stock/price range.
- `GET /api/product-families/{id}` — full family detail with axes, values, member SKUs, units, barcodes, and images.
- `POST /api/product-families` — create family + generate SKU matrix + units + barcodes atomically.
- `PUT /api/product-families/{id}` — update family metadata, add new attribute combinations, or update existing SKUs without deleting sold SKUs.
- `POST /api/product-families/{id}/bulk-price` — payload: `{ attribute_value_id, rules: [{ unit_type_or_name, selling_price?, purchase_price?, half_wholesale_price?, wholesale_price?, min_price?, factor? }] }`.
- `GET /api/products` (existing) — supports `?brand_id=`, `?family_id=`, and `?group_by_family=1` (returns family summaries alongside standalone products without breaking ungrouped callers).
- `GET /api/storefront/{slug}/catalog` (existing `PublicStorefrontController`) — supports `?brand_id=` filter, returns `brands` list for storefront filter chips, and groups `ProductFamily` members into one storefront card with attribute selector metadata.

---

## UI/UX Specification (`apps/web`)

Follow [DESIGN.md](../DESIGN.md) and [PRODUCT.md](../PRODUCT.md): RTL-first logical CSS properties, Pine `#0F4C3A` primary actions, Emerald `#22C55E` accents, Tajawal typography, dark-mode support, visible focus rings, and 8pt spacing.

### 1. `/admin/products/brands` (New Page)
- Matches existing categories/products admin chrome.
- KPI strip (total brands, active brands, linked products count).
- Searchable table with logo thumbnail, Arabic/English name, slug, SKU/family count, active toggle, sort order, and edit/delete actions.
- Empty state guides merchant to add their first brand (e.g., `تايجر`, `بيج شيبس`).
- Add/edit modal uploads logo via existing `/api/media/upload` pipeline.

### 2. Brand Combobox + Quick Add
- Replace the free-text `<input>` in [new/page.tsx](file:///root/.t3/worktrees/MO7I-Cashier/t3-3163a20b-c9c608f9e657ee6a/apps/web/src/app/admin/products/new/page.tsx#L580-L588) and `[id]/edit/page.tsx` with a searchable Combobox backed by `/api/brands`.
- Includes inline **«+ إضافة شركة سريعة»** modal/popover that creates a `Brand` and selects it immediately without losing form state.

### 3. Multi-Barcode Control (Unit Table)
- Inside the units table on create/edit pages, allow each unit row (`كيس`, `كرتونة`) to show its primary barcode input plus a compact badge (`+1` / `+2`) expanding a popover for alias/old barcodes and barcode type (`مصنّع`, `كرتونة`, `داخلي`, `بديل`).
- Debounced live uniqueness validation via `/api/barcodes/check` showing the exact conflicting product/unit name in Danger `#ef4444` before save.

### 4. Product Family 4-Step Wizard (Inside `/admin/products/new` + `/admin/products/families/[id]`)
Add a mode selector next to «منتج مخزني قياسي»: **«منتج بعائلة / خيارات (أطعم، أحجام)»**.
1. **بيانات العائلة:** Name (`شيبسي تايجر`), Category (`سناكس ← شيبسي`), Brand Combobox (`تايجر`), general gallery, taxable & storefront flags.
2. **المحاور والقيم (Attributes):** Pick or quick-create axes (e.g., `الطعم`: `جبنة`, `كباب`, `ملح وخل` × `الحجم`: `50جم`, `100جم`) rendered as removable chips. Shows live preview count (`3 × 2 = 6 أصناف`).
3. **قواعد التسعير والتعبئة السريعة:** Group rule rows by any axis value (defaulting to Size). Example:
   - `50جم` → كيس: شراء / بيع `10` | + كرتونة: معامل `24` / بيع `220`
   - `100جم` → كيس: شراء / بيع `20` | + كرتونة: معامل `12` / بيع `225`
   - Button **«تطبيق على كل الصفوف المطابقة»** populates the matrix while allowing per-SKU overrides.
4. **جدول المصفوفة بوضع السكانر السريع (Auto-Advance):**
   - Columns: الطعم/الحجم | سعر الكيس | باركود الكيس | عدد الكرتونة | سعر الكرتونة | باركود الكرتونة | رصيد افتتاحي.
   - Scanner mode toggle: pressing `Enter` (USB barcode scanner suffix) validates uniqueness against both local matrix rows and `/api/barcodes/check`, then automatically focuses the next barcode cell.
   - Colliding codes highlight in red, play/show inline error naming the conflict, and block submission.

### 5. Admin Products List (`/admin/products`)
- Add `Brand` filter dropdown backed by `/api/brands`.
- Add grouped view toggle (default ON when families exist): shows each `ProductFamily` as **one expandable row/card** (`شيبسي تايجر — 6 متغيرات`, brand badge, total base stock summary, price range). Expanding reveals all member SKUs with quick stock/barcode/unit preview.
- Family row action **«تعديل أسعار جماعي بالحجم»** opens a modal targeting any attribute value (e.g., `50جم`) with preview of affected SKUs before applying.

### 6. Cashier POS (`/admin/pos`)
- **Barcode scan path:** Unchanged UX speed — scanning any registered bag, carton, or alias barcode hits `/api/sales/barcode/{code}` and immediately inserts the exact SKU + unit + price into the cart with **zero modal**.
- **Touch grid path:** Add `Brand` filter chip strip alongside categories. Display a `ProductFamily` as one tile showing brand pill and variant count. Clicking opens a compact RTL picker drawer (`الطعم` pills → `الحجم` pills → `كيس / كرتونة` pills with live `available_stock` and price) with 44–48px touch targets.

### 7. Storefront
- Add `Brand` filter chips on catalog pages.
- Render each `ProductFamily` as one storefront product card (price range `من 10 إلى 20`).
- Product detail view displays flavor/size pills + unit switch (`كيس` / `كرتونة`), dynamically updating price, stock availability, SKU code, and unit/SKU image. Cart lines continue keying by `product_id + product_unit_id`.

---

## Edge Cases & Invariants

1. **Duplicate barcode across units, products, or request payload:** Rejected at both validation (checking intra-payload duplicates too) and DB level (`UNIQUE (tenant_id, barcode)`). Same barcode across **different tenants** is allowed.
2. **Duplicate `(flavor × size)` in same family:** Prevented by canonical sorted `variant_signature` (`UNIQUE (tenant_id, product_family_id, variant_signature)`).
3. **Carton return + void return round-trip:** Selling 1 carton (`factor=24`) deducts `24`; returning 1 carton restores `24`; voiding that return deducts `24` — net delta `0` (verified via `InventoryLedgerService`).
4. **Deleting a primary barcode when aliases exist:** Auto-promotes the oldest remaining barcode on that unit to `is_primary = true` and updates `product_units.barcode` (and `products.barcode` if default sale unit).
5. **Deleting a sold SKU from a family:** Soft-deactivates (`is_active = false`) instead of hard-deleting rows referenced by historical invoices.
6. **Legacy ungrouped products & API consumers:** Standalone products have `product_family_id = null`; `products.brand` and `products.barcode` / `product_units.barcode` stay mirrored until deprecated.
7. **Concurrent stock mutations:** `InventoryLedgerService` locks `Product` and `WarehouseInventory` rows inside a DB transaction (`lockForUpdate()`). Offline/POS optimistic sales pass `allowNegative = true`.
8. **RTL & Dark Mode:** Logical Tailwind properties (`ps-*`, `pe-*`, `ms-*`, `me-*`, `text-start`) and dark-surface variants on all new pages, drawers, modals, and tables.

---

## Testing & Acceptance Criteria

### Automated Backend Tests (`apps/backend/tests/Feature/`)
1. **`InventoryLedgerServiceTest`:**
   - Sell 1 carton (`factor=24`) → verify `products.stock_quantity` and `warehouse_inventory.quantity` both drop by `24`.
   - Return 1 carton (`sales_return`) → verify both restore by `24` and `sales_return_items` persists `product_unit_id`, `conversion_factor = 24`, `base_quantity = 24`.
   - Void that return (`voidReturn`) → verify both drop by `24` (regression test for `SalesController.php:804`).
   - Offline sync sale (`SyncController`) with `conversion_factor = 12` → verify deducts `12`.
   - Purchase invoice & purchase return with decimal/carton factor → verify 4-decimal `base_quantity` accuracy.
2. **`BrandAndBarcodeRegistryTest`:**
   - Backfill consolidates `"تايجر"`, `" تايجر "`, and `"تايجر"` into one `brands` row while keeping `"بيج شيبس"` separate.
   - Duplicate barcode rejected inside same tenant across `product_units` and across `product_barcodes` (422 / DB constraint).
   - Identical barcode allowed in Tenant B while present in Tenant A (strict `TenantScope` isolation).
   - Attaching old + new barcodes to the same unit resolves both in `/api/sales/barcode/{code}` to the same `product_unit_id`.
   - Deleting primary barcode promotes remaining alias to primary and mirrors `product_units.barcode`.
3. **`ProductFamilyTest`:**
   - Creating `شيبسي تايجر` with 3 flavors × 2 sizes creates 1 `product_families` row, 6 pure `products` rows, 12 `product_units` (`كيس` + `كرتونة`), and 12 `product_barcodes` atomically.
   - Duplicate `(جبنة × 50جم)` combination rejected by `variant_signature` uniqueness.
   - Bulk price update for `الحجم = 50جم` updates all 3 `50جم` SKUs and leaves all `100جم` SKUs untouched.
   - Brand filter and family grouping work accurately in `/api/products` and Storefront catalog endpoints.

### Manual & Automated Verification
- `npm run typecheck` passes across the monorepo.
- `npm --workspace=@mo7i/web run build` passes cleanly.
- Backend PHPUnit/Pest test suite for the 3 feature test files passes.
- RTL visual verification of `/admin/products/brands`, the 4-step family wizard (including scanner Enter auto-advance), `/admin/products` grouped accordion + bulk price modal, POS touch picker drawer, and Storefront family selector (light & dark mode).

---

## Out of Scope (Explicitly Deferred)

- **Flutter Merchant Clients** (`packages/muqtaren_admin`, `packages/muqtaren_api`, `packages/muqtaren_pos`, `apps/mobile`, `apps/desktop`): deferred to a follow-up phase after Backend + Web stabilize.
- **Assorted / Mixed Cartons (`AssortedCarton`):** rare cartons containing multiple flavors/SKUs under one barcode will be implemented later as dedicated `product_bundles` / `bundle_items`, never inside `product_units`.
- **Renaming `products` → `product_variants` across all 12+ downstream tables:** explicitly rejected in [ADR-0031](./adr/0031-brands-product-families-and-barcode-registry.md) in favor of `product_families` keeping `products` as pure sellable SKUs.
- **Hard-dropping legacy `products.brand`, `products.barcode`, `product_units.barcode`, or `unit_factor` columns:** retained as synced mirrors during transition.
