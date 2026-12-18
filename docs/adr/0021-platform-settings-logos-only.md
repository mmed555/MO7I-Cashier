# ADR 0021 — Platform settings are logos only

## Context

`/super-admin/settings` mixed platform logo uploads with a Theme Engine (colors, buttons, alerts, per-tenant visual overrides). That assumed admin/control-plane chrome was themable. Product intent is Shopify-like: **storefront** themes only; **admin UI stays on fixed MUQTAREN tokens**. Color/button/alert controls in settings had no lasting product value.

## Options considered

1. Keep densified Theme Engine and gradually wire it to storefronts.
2. Strip settings to platform logo/favicon assets only; move storefront theming to a dedicated theme marketplace effort.
3. Delete `/super-admin/settings` entirely and fold logos into `/super-admin/themes`.

## Decision

Option 2. Settings page retains logo + favicon uploads for platform brand assets. Storefront theme marketplace (catalog, paid/free/subscription, custom upload) is a separate wayfinder effort. Admin chrome continues to use `--mq-*` only.

## Consequences

- Removed global/tenant color, typography, button, and alert editors from settings.
- Existing `themes` table + `/super-admin/themes` remain until the marketplace redesign; they must not restyle admin chrome.
- Follow-up: glossary + wayfinder map for Storefront Theme marketplace.
