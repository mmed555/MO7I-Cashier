# Phased Monorepo Restructuring Roadmap

We will execute the platform restructuring across five strictly sequenced, verifiable phases:
1. Phase 1: Turborepo Monorepo Scaffolding (`apps/backend`, `apps/web`, `packages/shared-types`).
2. Phase 2: Core SaaS Multi-Tenancy (Postgres RLS, Subdomain routing, Sanctum cross-platform auth).
3. Phase 3: Desktop POS Application (`apps/desktop` via Tauri, local SQLite, and POS webview).
4. Phase 4: Cross-Platform Mobile Application (`apps/mobile` via Expo with customer and merchant modes).
5. Phase 5: Hardware & Production Hardening (Native Rust ESC/POS thermal printing, billing webhooks).
