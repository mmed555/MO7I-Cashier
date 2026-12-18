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

## Consequences

- Legacy `/super-admin/themes` and `ThemeProvider` admin CSS binding must be redesigned or retired in follow-up wayfinder tickets.
- Implementation blocked on remaining grilling (editor depth, authors, payments, migration of old themes table).
- Glossary terms: Storefront Theme, Storefront Theme Package, Theme Marketplace.
