# 13. GitHub Actions CI Pipeline Architecture

Date: 2026-11-23

## Context
MUQTAREN Cashier is a multi-platform monorepo comprising a Next.js web application (`apps/web`), Tauri desktop POS (`apps/desktop`), Expo mobile app (`apps/mobile`), shared packages (`packages/shared-types`, `packages/sync-engine`), and a Laravel 11 SaaS core (`apps/backend`). Prior to this decision, pull request verification relied entirely on manual local developer runs without an automated integration gate, leaving `main` vulnerable to regressions in cross-package typing, sync conflict resolution, or backend tenant isolation.

## Options Considered
1. **Monolithic Unified Workflow**: Running monorepo and backend checks inside a single `.github/workflows/ci.yml` workflow on every pull request regardless of which files changed. (Prone to cross-domain build blockers; changes to frontend trigger backend runs and vice versa).
2. **Matrix Build with Native Compilations**: Compiling Tauri native Rust bundles and Expo Android/iOS binaries on every pull request. (Exhausts CI runner minutes, build time > 20 minutes per PR, fails fast feedback requirement).
3. **Domain-Isolated Separated Workflows with Path Filtering**: Dividing CI into two dedicated, path-filtered workflows:
   - `monorepo.yml`: Node.js 22, npm caching, monorepo typecheck across all workspaces, unit & hardware mock tests, and Next.js production build. Triggers exclusively on changes to `apps/web/**`, `apps/desktop/**`, `apps/mobile/**`, `packages/**`, `turbo.json`, and monorepo package manifests.
   - `backend.yml`: PHP 8.3, Composer caching, SQLite in-memory testing for fast Eloquent and tenant isolation assertion. Triggers exclusively on changes to `apps/backend/**`.

## Decision
We chose **Option 3: Domain-Isolated Separated Workflows with Path Filtering**.

- Workflows defined in `.github/workflows/monorepo.yml` and `.github/workflows/backend.yml`.
- Path-based filtering prevents redundant CI executions and insulates frontend PRs from backend test flakiness and vice-versa.
- Concurrency groups cancel redundant in-progress runs when new commits are pushed to active PRs.
- Fixed the database schema mismatch by introducing migration `2026_09_24_000002_add_tenant_id_and_phone_to_users_table.php` to guarantee tenant isolation and user provisioning compliance.

## Consequences
- **Positive**: Rapid PR feedback (< 2 minutes per domain), zero wasted runner minutes on irrelevant changes, isolated blast radius for test failures, automated enforcement of `AGENTS.md` verification criteria.
- **Negative / Trade-offs**: Changes spanning both monorepo and backend trigger two independent workflows. Native desktop/mobile binary compilation remains deferred to the release pipeline.
