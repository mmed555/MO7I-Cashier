# ADR 0017 — Super-admin shell information architecture

## Context

The platform control plane at `/super-admin` exposed a flat 12-item sidebar, a weak login card, and mixed MUQTARIN branding. Operators could not scan groups of work (growth vs ops vs integrations), and role badges did not drive navigation visibility.

## Options considered

1. Keep a flat link list and only restyle colors.
2. Group navigation into IA sections, filter by `platform_role`, and align login/shell with MUQTAREN tokens and official logo assets.
3. Build a full command-palette + redesign every inner CRUD page in one PR.

## Decision

Option 2 for this change set. Navigation lives in `SUPER_ADMIN_NAV_GROUPS` with role filters. Login becomes a split Pine/Canvas shell. Full page redesigns (settings/pages CRUD density) and WasenderAPI remain follow-ups.

## Consequences

- Support/billing roles see a shorter nav.
- Settings nested routes (`nova`, `media-search`) stay under Integrations while `/super-admin/settings` uses `exact` matching so it does not stay active on children.
- Wasender provider shipped in ADR 0019 / PR #94.
- Settings/pages density shipped in ADR 0020.
- Command palette remains a follow-up.
