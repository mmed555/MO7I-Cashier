# ADR 0028 — Shared Flutter admin package `muqtaren_admin`

## Context

Merchant Client Apps (ADR 0025) duplicated the same admin screens under `apps/mobile/lib` and `apps/desktop/lib`. Wave 1 of map [#154](https://github.com/mmed555/MO7I-Cashier/issues/154) needs one `/admin` dashboard hub on both clients. Decisions [#159](https://github.com/mmed555/MO7I-Cashier/issues/159) and [#160](https://github.com/mmed555/MO7I-Cashier/issues/160) froze the package boundary and the sidebar-group order. Issue [#163](https://github.com/mmed555/MO7I-Cashier/issues/163).

## Options considered

1. Keep copying screens into both apps.
2. Split each sidebar group into its own package now.
3. One shared Flutter package, `packages/muqtaren_admin`, and move the existing duplicated screens into it on this wave. Shell, auth/session storage, Drift open, and the sync badge stay in each app. Desktop print and drawer stay in `apps/desktop`.

## Decision

Option 3.

- Both apps depend on `muqtaren_admin`.
- POS mode opens **لوحة القيادة** first. The hub reads `GET /api/reports/dashboard-summary` through the existing `ReportsClient`. No new Laravel route.
- Quick actions open screens that already exist (POS, products, warehouses, sales, treasury, reports).
- Nova streaming stays a defer note on the hub. Inventory and sales depth stay in later waves.
- Callers move, then the duplicate app files are deleted in the same change.

## Consequences

- Later parity waves add screens to this package until size becomes a real problem.
- Wave 2 (issue #165) deepens المخزون والأصناف in this package: product create/edit, categories, barcodes, movement, expiries, warehouse stock, transfers, audits, and waste. Calls stay on the Laravel routes already mapped in #157. No new backend route.
- Wave 3 (issue #167) deepens المبيعات والمالية: sales returns, held invoices, shift invoices, price check, admin invoice, KDS, digital services, delivery, purchases, treasury expenses/drawer/shift close, and accounting chart/journal/statements. Same existing Laravel routes. No new backend route.
- Wave 4 (issue #168) deepens العروض والتسويق والولاء: promotion create/update/toggle/delete/evaluate, coupons, loyalty earn/redeem/adjust, price quotations, and WhatsApp settings/campaigns/templates/logs. Same existing Laravel routes from #157. No new backend route. Storefront العروض stays read-only.
- Wave 5 (issue #172) deepens صيانة والضمان: ticket list/detail/intake, status transitions, spare parts, warranty check, certificates, claims, and policies. Same existing Laravel routes from #157 (`/maintenance-tickets`, `/warranties`). No new backend route.
- Wave 6 (issue #174) adds ثيمات المتجر: catalog, free install, installed instances, activate, draft/publish/preview, and custom zip upload. Same existing Laravel routes from #157 (`/storefront-themes`). No new backend route. Paid checkout stays on the web.
- Wave 7 (issue #176) deepens الإدارة والتقارير: customer create/update, statement, collection, postpone, monthly dues, and dormant accounts; employee attendance, advances, and payroll; the remaining `/api/reports/*` suites; store settings and subscription plan change; roles and action-permission toggles. Same existing Laravel routes from #157. No new backend route. Shell destinations stay the same.
- Wave 8 polish (issue #178) adds `/admin/products/bulk-media` inside the products section (`POST /api/products/media/bulk-import`, ZIP and/or CSV, dry-run) and `/admin/customers/analytics` inside the customers section (dormant windows plus credit-risk from `GET /api/customers`). Nova stays a dashboard defer card. No new Laravel route. Shell nav indexes stay the same.
- `SanctumSession` is imported from `package:muqtaren_api/auth.dart` inside the package. Secure storage stays app-local.
- Light and dark MUQTAREN themes live with the package. Apps apply both on `MaterialApp`.
