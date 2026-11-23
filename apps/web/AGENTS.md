# Web Application Agent Instructions — `@mo7i/web`

This package contains the Next.js 16 web storefronts, tenant dashboard, and super-admin interface.

> [!IMPORTANT]
> All AI agents working in this directory MUST strictly follow the root [AI Agent Operating Rules](../../AGENTS.md), including the **Strict PR Workflow (No direct push to main)**, branching conventions, testing gates, and PR templates.

---

## 1. Architecture & App Router Conventions

1. **Next.js 16 Standards:**
   - Always default to React Server Components (RSC).
   - Use `'use client'` strictly at the leaf component level when client state (`useState`, `useEffect`), browser events, or window APIs are needed.
   - Route Handlers (`app/api/`) are reserved for BFF (Backend For Frontend) utilities; primary business logic and data persistence reside in `apps/backend`.
2. **Multi-Tenant Subdomain Routing:**
   - Multi-tenant routing is orchestrated in `src/middleware.ts`.
   - Wildcard subdomains (`{subdomain}.casher.app`) route requests into tenant-scoped views.
   - Root domain (`casher.app`) routes to marketing storefront and super-admin portals.
3. **Shared Types Integration:**
   - Never define duplicate local interfaces for Tenant, Product, User, or Invoice entities.
   - Always import canonical DTOs from `@mo7i/shared-types`.

---

## 2. UI, Language, and RTL Standards

1. **RTL First:**
   - The primary audience is Arabic-speaking retail and e-commerce.
   - All layouts must enforce `dir="rtl"` with proper logical Tailwind properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`).
2. **Typography:**
   - Primary Arabic fonts are **Tajawal** and **Cairo**.
   - Zero letter-spacing on Arabic typography.
3. **Component Consistency:**
   - Use Shadcn UI / Radix primitives with Tailwind CSS.
   - Responsive design tested on mobile (375px) up to desktop (1920px).

---

## 3. Verification Gate

Before submitting any PR touching `apps/web`:
```bash
# Typecheck
npm --workspace=@mo7i/web run typecheck

# Production build
npm --workspace=@mo7i/web run build
```
Never open a PR without clean verification outputs.
