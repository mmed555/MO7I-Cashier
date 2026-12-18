# ADR 0020 — Super-admin settings & pages density

## Context

ADR 0017 shipped the SA shell IA and login. Inner CRUD surfaces (`/super-admin/settings`, `/super-admin/pages`) remained long single-scroll forms with gray card chrome, purple status pills, and weak MUQTAREN token usage. Operators needed denser, scannable control-plane pages without a full product rewrite.

## Options considered

1. Cosmetic class tweaks only on the existing monoliths.
2. Shared SA primitives (`SaPageHeader`, `SaPanel`, `SaChip`, …) + section rail for settings + denser pages tree; keep API contracts.
3. Rebuild every SA CRUD page and add a command palette in one PR.

## Decision

Option 2. Introduce `apps/web/src/components/super-admin/` as the shared chrome. Settings uses a section rail (هوية / شعارات / ألوان / أزرار) and a compact tenants table. Pages Manager uses denser tree rows and the same chip/button language. Command palette remains a follow-up.

## Consequences

- Future SA pages should reuse the kit instead of inventing new gray/purple pills.
- Settings logic is unchanged (same `/api/settings` and tenant `theme_settings` payloads).
- Logo upload grids are shared via `logo-asset-grids.tsx` to cut duplication.
- Superseded for scope by ADR 0021: settings keep logos only; storefront themes move to a marketplace model.
