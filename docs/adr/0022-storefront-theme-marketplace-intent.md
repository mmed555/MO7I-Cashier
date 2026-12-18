# ADR 0022 — Storefront Theme Marketplace (product intent)

## Context

Earlier work treated theming as SuperAdmin/control-plane color engines and CSS variables on admin chrome. Product intent is Shopify-like: themes customize the **Tenant Storefront only**; merchant admin, POS, and SuperAdmin stay on fixed MUQTAREN tokens. Platform settings retain logos only (ADR 0021).

## Options considered

1. Continue Theme Engine as admin-wide CSS variable skinning.
2. Storefront-only Theme Marketplace: Tenant picks/installs themes; SuperAdmin publishes/prices; themes are full file packages; free / one-time / subscription from day one.
3. Defer marketplace; ship palette customization on the storefront only.

## Decision

Option 2 (grilling round 1, confirmed):

- **Chooser**: Tenant admin selects the active Storefront Theme; SuperAdmin manages the catalog (publish/pricing).
- **Scope**: Public Storefront surfaces only (home, products, cart, checkout, content pages). Admin/POS/SA out of scope forever for themes.
- **Package**: Full custom template package (sections + images/files + `theme.json`), not colors/fonts alone. Custom developers follow authoring docs.
- **Commerce**: Catalog pricing models (free / one-time / monthly) ready from launch day, even if the first published theme is free.

## Round 2 (confirmed)

- **Theme Editor**: After install, Tenant edits section content (copy/images/order) in a merchant Theme Editor without editing package code. Palette-only product rejected.
- **Catalog authors at launch**: MUQTAREN (SuperAdmin) publishes marketplace themes; Tenant may upload a custom package for their own store. Third-party developer marketplace is desired product vision but deferred to a separate GitHub issue (not launch-blocking).
- **Payments**: Theme purchase/subscription uses the same Stripe/Paymob billing path bound to the Tenant account. Additional payment gateways are a later issue.
- **Legacy**: Replace `/super-admin/themes` + admin-binding `ThemeProvider` with the Marketplace catalog of file packages. Do not keep them as an admin color engine.

## Consequences

- Launch path: SA catalog + Tenant install/upload + Theme Editor + Stripe/Paymob commerce.
- Deferred (tracker issues, not this ADR’s build): third-party theme authors marketplace; services marketplace (marketers/staff/devs); extra payment gateways.
- Remaining fog before `/to-spec`: package contract, editor IA, preview/publish, subscription lifecycle, storage, migration of `themes` table — tracked on the wayfinder map.
