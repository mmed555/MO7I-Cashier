# Row-Level Multi-Tenancy Isolation

We will use a single PostgreSQL database with row-level isolation via `tenant_id` and global Eloquent scopes (`TenantScope`) for the core SaaS platform, rather than separate databases per tenant. This drastically reduces migration overhead, minimizes connection pooling strain, and simplifies bi-directional synchronization with edge desktop and mobile databases while preserving enterprise isolation through Postgres Row-Level Security (RLS).
