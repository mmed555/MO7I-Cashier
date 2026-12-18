# ADR 0023 — Storefront Theme commerce lifecycle

## Context

ADR 0022 requires free / one-time / monthly Theme Marketplace pricing from day one via Stripe/Paymob. #99 introduced Theme Instances (installed package + overrides; one active). We need a hard rule for entitlement, activation, renewal, and lapse without further grilling (operator authorized AFK resolution).

## Options considered

1. Soft-lock storefront on unpaid theme (banner only; keep serving paid theme).
2. Entitlement gate: only entitled themes may be **active**; on subscription lapse after a short grace, auto-deactivate and fall back to a free/default Theme Instance; keep Instance + overrides for reactivation.
3. Delete Theme Instance on lapse (forces re-customize after renew).

## Decision

Option 2.

### Pricing models (catalog SKU)

Each catalog theme declares `pricing_model`: `free` | `one_time` | `subscription` (monthly). Stripe/Paymob checkouts reuse the Tenant billing customer; webhooks are idempotent like platform invoices.

### Entitlement

- **free**: entitlement created on install; perpetual.
- **one_time**: entitlement after successful paid webhook; perpetual.
- **subscription**: entitlement `active` while period covers now; `past_due` during grace; `expired` after grace.
- **custom upload**: no marketplace charge; entitlement perpetual for that Tenant only (not resellable).

### Theme Instance link

Creating a Theme Instance from a catalog theme requires a non-expired entitlement (or free/custom). One active Theme Instance per Tenant. Switching active theme does not delete others.

### Lapse (subscription)

1. On period end → `past_due` + **3-day grace** (same length as platform SaaS grace default).
2. During grace: active theme keeps serving; merchant admin shows renew CTA.
3. After grace → entitlement `expired`. If the active Theme Instance depended on that entitlement, platform **deactivates** it and activates the Tenant’s newest entitled free Instance, else the platform default free theme (creates Instance if missing). Overrides on the lapsed Instance are **kept**.
4. Renew/resubscribe restores entitlement; merchant may re-activate the previous Instance without re-uploading.

### Draft / preview / publish (editor)

Settled here to clear map fog: each Theme Instance holds **draft** overrides and **published** overrides. Public Storefront serves **published** only. Theme Editor Preview opens the Tenant Storefront Host with a short-lived preview token that renders **draft**. Publish copies draft → published atomically.

### Package storage

Versioned packages live on the platform media/object disk under `storefront-themes/{catalog_theme_id}/{version_hash}/` (immutable). Theme Instances reference `package_version_id`, not a mutable blob.

## Consequences

- Commerce tables conceptually: catalog theme, package version, entitlement, theme instance (draft/published overrides).
- Dunning for theme subs can share webhook patterns with platform billing; do not couple theme lapse to Tenant SaaS suspension.
- Spec/tickets must include grace + fallback behavior tests.
