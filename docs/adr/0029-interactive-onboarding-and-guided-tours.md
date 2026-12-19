# ADR 0029: Interactive Onboarding Wizard and Spotlight Guided Tours

- **Status:** Accepted
- **Date:** 2026-12-19

## Context

New MUQTARIN-Cashier tenants registering via `/register` (`TrialSignup`) were routed to a minimal 4-step `/onboarding` page without a welcome screen, persisted step progress, "complete later" deferral, warehouse customization, or completion guidance. Inside `/admin/*` and `/delivery/driver`, users only had static screenshot modals (`PageGuideModal`), with no live element-level walkthroughs, no role/permission-aware tour targeting, no versioned re-announcements when features evolve, and no database-backed progress tracking across devices.

We need a complete, multi-tenant-safe User Onboarding & Interactive Spotlight Guided Tours system across Laravel 11 + PostgreSQL/MySQL and Next.js 16 + React 19 + Tailwind CSS v4 (full RTL).

## Options Considered

1. **Third-party tour library (`driver.js` or `react-joyride`):**
   - `react-joyride` has known React 19 peer dependency friction and weak RTL logical-property defaults.
   - `driver.js` injects global imperative DOM styles that frequently conflict with Tailwind v4, Radix UI `Dialog`/`Sheet` focus traps, and Next.js App Router client transitions.
2. **Native lightweight Spotlight engine over React 19 + Framer Motion + ResizeObserver (Chosen):**
   - Zero new npm runtime dependencies; reuses `framer-motion` and `lucide-react` already installed in `apps/web`.
   - Full control over RTL logical positioning, auto-flip collision detection, automatic mobile Bottom Sheet transformation, `prefers-reduced-motion`, keyboard navigation (`Escape`, RTL-aware `ArrowRight`/`ArrowLeft`), `data-tour` stability, and `z-index` layering with `Radix Dialog` and `PageGuideModal`.
   - Seamlessly integrates with the existing `PageGuideModal` into a single unified Help Center trigger.

## Decision

1. **Database-First Persistence with Row-Level Multi-Tenancy:**
   - Global tour catalog tables (`guided_tours`, `guided_tour_steps`) store tour definitions, `route_pattern`, `version`, `is_active`, `auto_launch`, `target_roles`, optional `required_action`, and ordered steps bound to stable `data-tour` keys.
   - User-scoped progress tables (`user_onboarding_states`, `user_tour_progress`) store `user_id` and `tenant_id` (applying `BelongsToTenant` / `TenantScope` for tenant isolation, nullable `tenant_id` for `super_admin`).
   - `localStorage` is used strictly as a fast client cache; PostgreSQL/MySQL is the single source of truth.
2. **Tour Versioning & Role/Permission Enforcement:**
   - Server-side `GET /api/tours/bootstrap` filters active tours and individual steps against `user_type` and `Role::hasActionPermission()` before returning payloads.
   - Raising `guided_tours.version` (via `/super-admin/tours`) causes `seen_version < tour.version` for eligible users, surfacing a non-blocking update prompt without wiping historical completion metrics.
3. **Balanced Auto-Launch Policy:**
   - High-value entry tours (`admin_dashboard` and `admin_pos`) default to `auto_launch = true` on first visit; secondary pages and version updates default to a subtle non-blocking prompt card (`ابدأ الآن` / `لاحقاً`) so active store operations are never interrupted unexpectedly. Super Admin `owner` staff can toggle `auto_launch` per tour.
4. **Upgraded `/onboarding` with Deferral:**
   - Preserves existing `/onboarding` route and `PATCH /api/store/onboarding` backward compatibility while adding Welcome Step, auto-saved step/draft progress, real default warehouse renaming, optional first-product creation or Global Catalog quick import, Completion Step, and `deferred` status allowing entry to `/admin` with an `OnboardingResumeBanner`.
5. **Unified Help Center & Super Admin Management:**
   - Consolidates live Spotlight Tours and the existing illustrated `PageGuideModal` behind a single top-bar trigger (`مركز المساعدة والجولات`).
   - Adds `/super-admin/tours` inside the existing Super Admin shell (`owner` full CRUD + version bump; `support` read-only stats).

## Consequences

- **Positive:** Zero extra frontend bundle dependencies; deterministic React 19 & RTL behavior; strict `TenantScope` isolation; zero modifications to protected auth/payment/CI paths; full Super Admin control over product education and release announcements.
- **Trade-offs:** Maintaining stable `data-tour="<key>"` attributes across admin screens becomes a lightweight frontend convention that future UI changes should preserve.
