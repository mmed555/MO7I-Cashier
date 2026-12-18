# ADR 0024 — Retire legacy admin ThemeEngine

## Context

`/super-admin/themes`, the `themes` table, `active_theme_id` in `system_settings`, and `ThemeProvider` loading `/api/theme/active` into admin CSS variables (`--primary-color`, etc.) assumed control-plane/admin chrome was themable. Product intent (ADR 0021–0023) is Storefront-only Theme Marketplace; admin/POS/SA stay on fixed `--mq-*` tokens.

## Options considered

1. Keep legacy ThemeEngine for admin; add Marketplace beside it.
2. Replace SA themes UI with Marketplace catalog admin; stop ThemeProvider from binding admin CSS; archive legacy `themes` rows.
3. Hard-delete `themes` table immediately in one PR without catalog replacement.

## Decision

Option 2, sequenced:

1. **Stop the bleed**: ThemeProvider must not apply `/api/theme/active` properties to admin/POS/SA shells (serve fixed `--mq-*` only). Storefront rendering will consume Theme Instance published overrides + package assets instead.
2. **Replace UI**: `/super-admin/themes` becomes Marketplace catalog management (upload/publish/price/cover) — not a color picker CRUD for admin skins.
3. **Data**: Treat existing `themes` / `active_theme_id` as **legacy archive**. Do not auto-migrate color JSON into Storefront Theme Packages (incompatible model). Export optional for audit; new catalog starts clean with MUQTAREN reference package(s).
4. **APIs**: Deprecate public `GET /api/theme/active` for chrome theming; Marketplace + Tenant Theme Instance APIs replace it. Keep read stub returning null/default until callers migrate, then remove.

## Consequences

- Seeded “MUQTARIN Pine / Emerald Accent” admin skins are obsolete as admin themes; any useful palette belongs only inside a Storefront Theme Package if redesigned.
- Implementation tickets must include removing ThemeProvider side effects from `apps/web` admin layouts and rewriting SA themes page.
- No Tenant downtime expected: storefront today does not depend on admin ThemeEngine for Shopify-like packages yet; fallback remains current storefront code until Marketplace ships.
