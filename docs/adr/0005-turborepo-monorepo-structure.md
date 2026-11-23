# Turborepo Monorepo Organization

We will structure the repository as a Turborepo monorepo separating apps (`apps/backend`, `apps/web`, `apps/desktop`, `apps/mobile`) and shared packages (`packages/types`, `packages/sync-engine`, `packages/api-client`). This enforces single source of truth for TypeScript types and validation schemas across all client platforms while managing build and test caches efficiently.
