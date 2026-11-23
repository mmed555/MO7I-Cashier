# 13. GitHub Actions CI Pipeline Architecture

Date: 2026-11-23

## Context
MO7I-Cashier is a multi-platform monorepo comprising a Next.js web application (`apps/web`), Tauri desktop POS (`apps/desktop`), Expo mobile app (`apps/mobile`), shared packages (`packages/shared-types`, `packages/sync-engine`), and a Laravel 11 SaaS core (`apps/backend`). Prior to this decision, pull request verification relied entirely on manual local developer runs without an automated integration gate, leaving `main` vulnerable to regressions in cross-package typing, sync conflict resolution, or backend tenant isolation.

## Options Considered
1. **Monolithic Sequential Pipeline**: Running all lint, typecheck, build, and backend tests in a single runner job sequentially. (Simple, but high execution time and slow PR feedback).
2. **Matrix Build with Native Compilations**: Compiling Tauri native Rust bundles and Expo Android/iOS binaries on every pull request. (Exhausts CI runner minutes, build time > 20 minutes per PR, fails fast feedback requirement).
3. **Partitioned Dual-Job Parallel Pipeline**: Splitting the workflow into two concurrent jobs:
   - `monorepo`: Node.js 22, npm caching, monorepo typecheck across all workspaces, unit & hardware mock tests, and Next.js production build.
   - `backend`: PHP 8.3/8.4, Composer caching, SQLite in-memory testing for fast Eloquent and tenant isolation assertion.
   Native desktop/mobile binary compilations are deferred to separate release triggers.

## Decision
We chose **Option 3: Partitioned Dual-Job Parallel Pipeline**.

- Workflow defined in `.github/workflows/ci.yml`.
- Triggers on `pull_request` targeting `main` and direct `push` to `main`.
- Concurrency group cancels redundant in-progress runs when new commits are pushed.
- `monorepo` job validates TypeScript invariants across `@mo7i/web`, `@mo7i/desktop`, `@mo7i/mobile`, `@mo7i/shared-types`, and `@mo7i/sync-engine`, executes unit tests, and verifies the Next.js production bundle.
- `backend` job validates Laravel test suites using in-memory SQLite to deliver sub-3-minute PR feedback cycles.

## Consequences
- **Positive**: Rapid PR feedback (< 3 minutes), automated enforcement of `AGENTS.md` verification criteria, parallelized runner execution, zero credential leakage risk on pull requests.
- **Negative / Trade-offs**: Native Rust/Tauri compilation errors or Expo native configuration flaws are caught at release pipeline stage rather than individual PRs. Real PostgreSQL specific behaviors must be supplemented with end-to-end integration environments if native vector/JSONB queries deviate from SQLite dialect.
