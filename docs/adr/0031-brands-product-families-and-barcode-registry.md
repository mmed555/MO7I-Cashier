# ADR-0031: First-Class Brands, Product Families, Barcode Registry & Unified Stock Ledger

- **Status:** Accepted
- **Date:** 2026-12-21
- **Extends:** [ADR-0016](0016-product-units-and-per-unit-media.md) (Product Units and Per-Unit Media Galleries)

## Context

Real-world retail/FMCG catalogs (e.g., **شيبسي تايجر** and **شيبسي بيج شيبس**) expose four structural gaps in the current catalog schema:

1. **Free-text brand field:** `products.brand` is an unconstrained string (`apps/backend/app/Http/Controllers/ProductController.php:253`, `apps/web/src/app/admin/products/new/page.tsx:581`), causing duplicate/inconsistent brand names (`تايجر`, `تايجر `, `Tiger`) and preventing brand logos, structured management, and reliable filtering.
2. **No grouping for multi-flavor × multi-size products:** Each `(flavor × size)` combination has its own price, barcodes, and independent inventory count, so it cannot be modeled inside `product_units` (which share a single `products.stock_quantity` pool via conversion factor). Without a grouping layer, 8 flavors × 3 sizes pollute the catalog/storefront as 24 unrelated rows and force manual price edits one by one.
3. **Unenforced barcode uniqueness:** Neither `products.barcode` nor `product_units.barcode` has a tenant-scoped database uniqueness constraint (`ProductController.php:278`). Duplicate barcodes cause ambiguous scanner lookups, and units cannot hold multiple barcodes (e.g., old and new manufacturer barcodes during packaging transitions).
4. **Stock-conversion drift across item tables:**
   - `sales_invoice_items` stores `conversion_factor` (`decimal(8,3)`) but lacks `product_unit_id` and `base_quantity` (`2026_09_18_000001_create_sales_module_tables.php:69-88`).
   - `sales_return_items` lacks `product_unit_id`, `conversion_factor`, and `base_quantity` (`2026_09_18_000001_create_sales_module_tables.php:125-136`). Consequently, `SalesController::voidReturn` (`SalesController.php:804`) decrements raw `$item->quantity` without multiplying by `conversion_factor`, corrupting stock when voiding a carton return.
   - `purchase_invoice_items` and `purchase_return_items` use `unit_factor` (`decimal(10,4)`) without `product_unit_id` or `base_quantity`.

Additionally, 12+ downstream tables reference `product_id` directly (`sales_invoice_items`, `sales_return_items`, `purchase_invoice_items`, `purchase_return_items`, `warehouse_inventory`, `warehouse_transfer_items`, `stock_transactions`, `stock_audit_items`, `damaged_goods`, `maintenance_parts_used`, `kitchen_order_items`, `product_warranties`).

## Decision

### 1. First-Class `brands` Entity
- Add tenant-scoped `brands` table: `id`, `tenant_id`, `name`, `name_en`, `slug`, `logo_url`, `sort_order`, `is_active`, `timestamps`, with `UNIQUE (tenant_id, slug)` and normalized lookup index `(tenant_id, name)`.
- Add nullable `brand_id` FK (`nullOnDelete`) on `products` and `product_families`.
- Provide an idempotent data migration that normalizes existing `products.brand` strings (trim/collapse whitespace, case-folded matching), creates `brands` rows, and backfills `products.brand_id`. Retain `products.brand` temporarily as a synced read-compatibility mirror until all consumers read `brand_id`.
- Admin surface: `/admin/products/brands` management page (matching `ProductCategory` CRUD), searchable Combobox + inline «+ إضافة شركة سريعة» in product/family forms, and brand filters in Admin Products, POS, and Storefront.

### 2. Normalized `product_families` + Attributes (Keeping `products` Pure SKUs)
We explicitly **rejected**:
- Self-referencing `parent_product_id` + `is_parent_group` inside `products` (leaks fake non-sellable rows into every inventory/report/alert query).
- Renaming `products` to a template table with a new `product_variants` table across all 12+ downstream tables and sync engine at this stage.

Instead, we adopt **Option 1**:
- **`products` remains 100% pure sellable SKUs** (every row has real stock, pricing, and `product_units`; zero fake parent rows).
- Add **`product_families`** table: `id`, `tenant_id`, `name`, `name_en`, `slug`, `description`, `category_id` (FK `product_categories`), `brand_id` (FK `brands`), `primary_image_url`, `is_taxable`, `show_in_store`, `is_active`, `timestamps`.
- Add **`product_attributes`** table: `id`, `tenant_id`, `name` (e.g. `الطعم`, `الحجم`), `code`, `sort_order`, `timestamps`, with `UNIQUE (tenant_id, code)`.
- Add **`product_attribute_values`** table: `id`, `tenant_id`, `attribute_id` (FK `product_attributes`), `value` (e.g. `جبنة متبلة`, `50جم`), `color_hex` (nullable), `sort_order`, `timestamps`, with `UNIQUE (tenant_id, attribute_id, value)`.
- Add **`product_family_attributes`** pivot (`family_id`, `attribute_id`, `sort_order`) declaring which axes belong to a family.
- Add **`product_attribute_value_assignments`** pivot (`tenant_id`, `product_id`, `attribute_id`, `attribute_value_id`) with `UNIQUE (product_id, attribute_id)`.
- Add nullable `product_family_id` (FK `nullOnDelete`) and `variant_signature` (`string(255)`, canonical sorted `attrId:valId` pairs) on `products`, with `UNIQUE (tenant_id, product_family_id, variant_signature)` so duplicate `(طعم × حجم)` combinations inside the same family are impossible at the database level.
- Standalone simple products (no variants) keep `product_family_id = null` and `variant_signature = null` — zero overhead.
- Each member SKU owns its own `stock_quantity` and `product_units` (`كيس`, `علبة`, `كرتونة`) per ADR-0016.
- **Mass Pricing by Attribute Value:** Provide a bulk-pricing endpoint (`POST /api/product-families/{id}/bulk-price`) that updates prices (retail, semi-wholesale, wholesale, min price) and optionally unit pack prices for all family SKUs matching a selected attribute value (e.g., `الحجم = 50جم`) inside a single DB transaction.

### 3. Dedicated `product_barcodes` Registry
- Add tenant-scoped **`product_barcodes`** table: `id`, `tenant_id`, `product_unit_id` (FK `product_units`, `cascadeOnDelete`), `barcode` (`string(100)`), `type` (`manufacturer | carton | internal | alias`), `is_primary` (`boolean`), `timestamps`.
- Enforce **`UNIQUE (tenant_id, barcode)`** at the database level.
- Backfill all existing distinct `product_units.barcode` (and legacy `products.barcode`) values into `product_barcodes` as `is_primary = true`. Any pre-existing duplicates discovered during backfill must be reported explicitly without silent loss (first row retained as primary; colliding rows flagged for merchant resolution in a migration/audit report).
- POS, Price Checker, and Admin search resolve barcodes via `product_barcodes` first (single indexed lookup), supporting multiple valid barcodes per pack/unit (e.g., packaging barcode transitions).
- Keep `product_units.barcode` and `products.barcode` mirrored to the primary barcode for backward compatibility with existing read consumers and exports.

### 4. Unified Stock Ledger (`InventoryLedgerService`) & Schema Alignment
- Add `product_unit_id` (nullable FK `nullOnDelete`), widen `conversion_factor` to `decimal(14,4)` (aligning with `product_units.factor`), and add `base_quantity` (`decimal(14,4)`) on:
  - `sales_invoice_items`
  - `sales_return_items`
  - `purchase_invoice_items` (also adding `conversion_factor` alias or normalizing from `unit_factor`)
  - `purchase_return_items`
- Introduce a single backend service `App\Services\Inventory\InventoryLedgerService` that owns all stock increments/decrements across sales, sale voids, sales returns, return voids (`voidReturn`), purchases, purchase returns, adjustments, and transfers.
- Every movement runs inside a DB transaction with `lockForUpdate()`, computes or persists `base_quantity = round(quantity * conversion_factor, 4)`, updates both `products.stock_quantity` and `warehouse_inventory.quantity`, and writes a `StockTransaction` row.
- This permanently fixes `SalesController::voidReturn` (`SalesController.php:804`) and prevents future endpoints from forgetting `conversion_factor`.

### 5. Scope & Explicitly Deferred Work
- **In scope:** Backend (migrations, models, services, APIs, tests) + Web Admin / POS / Storefront (`apps/web`).
- **Deferred (Flutter clients):** `packages/muqtaren_admin`, `packages/muqtaren_api`, and `packages/muqtaren_pos` are intentionally deferred to a follow-up phase so web + backend stabilize first.
- **Deferred (Assorted / Mixed Cartons):** Most cartons contain a single flavor and single size (covered by `product_units`). Rare mixed cartons (e.g., 12 cheese + 12 kebab under one carton barcode) must **not** be forced into `product_units`; they will be modeled later as dedicated `product_bundles` / `bundle_items` (kits) composing multiple SKUs.

## Consequences

- **Positive:**
  - Zero fake rows in `products`; all 12+ downstream tables remain intact and backwards-compatible.
  - Database-enforced invariants prevent duplicate barcodes per tenant and duplicate `(طعم × حجم)` combinations per family.
  - All stock conversions flow through one tested service (`InventoryLedgerService`), eliminating carton/piece stock drift.
  - Brands become structured, reusable entities with logos and clean filtering across Admin, POS, and Storefront.
  - Fast scanner-first matrix creation and bulk pricing by size/attribute match real supermarket workflows.
- **Trade-offs:**
  - `products` continues to represent a sellable SKU rather than a template (mitigated clearly by `GLOSSARY.md` naming: `ProductFamily` vs `Product`).
  - Existing tenants with duplicate legacy barcodes need a surfaced cleanup list during backfill before enforcing strict uniqueness.
