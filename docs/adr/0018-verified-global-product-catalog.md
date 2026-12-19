# ADR 0018: Verified Global Product Catalog & Review Gate

- **Status:** Accepted
- **Date:** 2026-12-18
- **Deciders:** Platform Architecture / Product Engineering

## Context
Merchants onboarding to MUQTAREN Cashier or expanding their store catalog spend significant time manually typing product names, barcodes, multi-unit conversions, and finding/uploading product images. Meanwhile, the platform already hosts products added by platform administrators and other tenants.

Directly exposing one tenant's `products` table to other tenants violates multi-tenant data isolation (ADR 0001), risks leaking sensitive commercial fields (`purchase_price`, `stock_quantity`, `suppliers`), risks broken references when an originating tenant edits or deletes a product, and would allow unverified, misspelled, or imageless entries to pollute every store.

## Decision
We introduce an isolated, non-tenant **Global Master Product Catalog** (`global_catalog_products`) backed by a mandatory **SuperAdmin Review & Verification Gate**:

1. **Isolated Canonical Storage (`global_catalog_products`):**
   - Stores canonical product templates (`name`, `name_en`, `normalized_name`, `brand`, `category_name`, `description`, `barcode`, `unit`, `is_scale_item`, `suggested_retail_price`, `units_json`, `images_json`) alongside moderation metadata (`status`: `pending_review` | `approved` | `rejected` | `archived`, `source_type`, `source_tenant_id`, `source_product_id`, `verified_by_user_id`, `verified_at`, `rejection_reason`, `imports_count`).
   - Merchant operational fields (`purchase_price`, `stock_quantity`, `min_stock_level`, `sku`, `suppliers`) are **never** stored in or copied from the global catalog.

2. **Mandatory Review & Quality Gate:**
   - Merchant-originated submissions (`POST /api/products/{id}/nominate-catalog`) and merchant-sourced SuperAdmin pulls always enter as `pending_review`.
   - **Only `status = 'approved'` records** are searchable or importable by store managers.
   - Approval requires: non-empty canonical name, at least one valid unit, and at least one verified image (`images_json` or unit image).
   - SuperAdmin manages `/super-admin/catalog` to create official items directly as `approved`, inspect pending items, edit/clean names/units/barcodes/images before approval, or reject with a reason.

3. **Immutable Cross-Tenant Media Isolation (`catalog/products/...`):**
   - Global catalog images are snapshotted into `catalog/products/` (served via `/api/media/catalog/...`).
   - Approving a catalog item also seeds `shared_product_media` (ADR 0017) for tier-1 image search.
   - When a tenant imports an approved catalog product, catalog images are copied into `tenants/{tenantId}/products/` so each tenant owns an independent copy.

4. **Pricing, Stock & Duplicate Safety on Import:**
   - Imported products default to `stock_quantity = 0` and `purchase_price = 0` (editable by the importing merchant); optional `suggested_retail_price` may be pre-filled as editable retail price or overridden per item.
   - Duplicate barcodes (matched against `products.barcode` or `product_units.barcode` in the importing tenant) and already-imported `global_catalog_product_id` links are flagged in search results (`already_in_store = true`), blocked on single import (`422`), and safely skipped in bulk import.
   - Plan limits (`QuotaGuardService::ensureWithinLimit($tenantId, 'products')`) are enforced for every imported product.

5. **Dual Store Admin UX:**
   - **Pre-fill in `/admin/products/new`:** Search by name or barcode to populate the form, multi-units, and verified images before saving.
   - **Bulk Quick Import in `/admin/products`:** Multi-select modal with inline price/cost/opening-stock adjustment and duplicate badges.

## Consequences
- Zero risk of cross-tenant price/inventory leakage or broken foreign product references.
- Merchants get fast, high-trust onboarding with verified Arabic/English data, multi-unit hierarchies, and clean packshot images.
- SuperAdmin bears lightweight moderation responsibility for `pending_review` merchant nominations via a dedicated review queue.
