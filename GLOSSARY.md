# MO7I-Cashier SaaS & POS

Cloud-native multi-tenant SaaS platform integrating offline-first Point of Sale (POS), ERP, e-commerce storefronts, and cross-platform clients.

## Language

**Tenant**:
An independent business or merchant organization subscribed to the SaaS platform with isolated data.
_Avoid_: Company, client, subscriber, account

**TenantScope**:
An automated database scope that enforces row-level isolation by restricting queries to the active `tenant_id`.
_Avoid_: OrgFilter, tenant_filter

**POS (Point of Sale)**:
The high-speed cashier checkout terminal running on desktop, mobile, or web to create sales invoices and manage drawer shifts.
_Avoid_: Cash register, billing counter

**Storefront**:
The public online e-commerce catalog and checkout portal provided for each tenant's customers.
_Avoid_: Website, shop page

**SuperAdmin**:
The platform operator managing tenant subscriptions, billing plans, feature flags, and global metrics.
_Avoid_: Master admin, owner

**SyncQueue**:
The append-only local event log stored in SQLite that buffers offline transactions until synced with the cloud backend.
_Avoid_: Pending list, offline buffer

**EscPosDriver**:
The native hardware communication module that sends raw binary control codes directly to receipt printers and cash drawers.
_Avoid_: PrintHelper, web printer

**OptimisticSale**:
An offline-completed transaction accepted into the central ledger upon sync regardless of real-time inventory level.
_Avoid_: Unverified order, draft sale

**GracePeriod**:
The 3-day operational window granted to a tenant after payment failure before automated service suspension.
_Avoid_: Trial extension, overdue period

**ProvisioningWebhook**:
The automated callback from payment gateways that creates and configures tenant accounts and quotas in real time.
_Avoid_: Payment listener, activation hook
