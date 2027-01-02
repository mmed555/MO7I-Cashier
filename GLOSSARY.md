# MUQTAREN Cashier SaaS & POS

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

**POS Quick Pick**:
The default POS catalog view of in-stock products that have no registered barcode, shown so the cashier can tap loose items such as gum or eggs without scanning.
_Avoid_: Favorites, pinned SKUs, hotkeys grid

**Merchant Client Apps**:
The installable merchant-facing applications (phone and desktop) that expose the same admin/POS/storefront capabilities as the web merchant surface, with platform-appropriate UX. Built as Flutter clients; they are not the SuperAdmin or SaaS marketing site. Shared admin screens live in `packages/muqtaren_admin`.
_Avoid_: Native apps, companion apps, offline app only

**Storefront**:
The public online e-commerce catalog and checkout portal provided for each tenant's customers.
_Avoid_: Website, shop page

**Storefront Theme**:
A complete Storefront Theme Package that styles only the Tenant Storefront (layout, sections, images, and files). It never restyles SuperAdmin or merchant admin/POS chrome, and it is not a color/font picker.
_Avoid_: Admin theme, Theme Engine, dashboard skin, palette-only theme

**Storefront Theme Package**:
An uploadable archive of template sections, static assets (images/fonts/files), and a `theme.json` manifest that follows platform authoring rules for custom developers.
_Avoid_: Theme properties JSON blob, CSS variables row

**Theme Marketplace**:
The catalog where a Tenant installs a Storefront Theme — free, one-time paid, or subscription — or uploads a custom Storefront Theme Package. Pricing models are first-class from launch day. At launch, MUQTAREN publishes catalog themes; third-party Theme Authors are a later marketplace expansion.
_Avoid_: Theme Engine settings, color picker page

**Theme Editor**:
The merchant-admin UI where a Tenant customizes section content (text, images, order) of an installed Storefront Theme without editing package source. Edits land on draft overrides until Publish.
_Avoid_: Theme Engine, color picker, code IDE

**Theme Instance**:
A Tenant’s installed copy of a Storefront Theme Package version plus draft/published overrides. A Tenant may have many Instances; exactly one is active on the Storefront.
_Avoid_: Installed theme row, theme settings blob

**Theme Entitlement**:
The Tenant’s right to use a catalog Storefront Theme under a pricing model (free, one-time, or subscription), including grace and expiry for subscriptions.
_Avoid_: Theme license (ambiguous), purchase flag

**Theme Author**:
A party that publishes Storefront Themes to the Theme Marketplace. Launch authors are MUQTAREN only; external Theme Authors are deferred.
_Avoid_: Theme developer (ambiguous), plugin vendor

**Platform Logos**:
Platform-level logo and favicon assets managed under SuperAdmin settings for MUQTAREN brand surfaces (not a Storefront Theme).
_Avoid_: Tenant theme logos, store branding kit

**Platform Host**:
The SaaS marketing, auth, SuperAdmin, and Tenant admin/POS hostname(s) for the deployment (e.g. `cashier.muqtaren.com`, apex/`www`, and legacy `casher.app` / `mo7i-cashier.com` roots). Never treated as a Tenant slug.
_Avoid_: Root domain only, marketing domain only

**Tenant Storefront Host**:
The public shop hostname for one Tenant, shaped as `{slug}.muqtaren.com` (or legacy `{slug}.casher.app` / `{slug}.mo7i-cashier.com`), resolved from the Host header into that Tenant's Storefront.
_Avoid_: Merchant subdomain, shop URL, store domain

**SuperAdmin**:
The platform operator managing tenant subscriptions, billing plans, feature flags, and global metrics.
_Avoid_: Master admin, owner

**SyncQueue**:
The append-only local event log stored in SQLite that buffers offline transactions until synced with the cloud backend.
_Avoid_: Pending list, offline buffer

**EscPosDriver**:
The native hardware communication module that sends raw binary control codes directly to receipt printers and cash drawers. The shipping desktop module is `packages/muqtaren_print` (TCP `:9100`, owned USB write, mock). Legacy behaviour reference: `reference/legacy-tauri-desktop`.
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

**PlatformStaff**:
An internal operator account belonging to the platform team with scoped administrative roles such as Owner, Support, or Billing.
_Avoid_: System user, backend admin

**ImpersonationSession**:
A time-bounded, audited diagnostic login allowing authorized PlatformStaff to inspect a Tenant's environment without knowing the owner's password.
_Avoid_: Shadow login, admin takeover

**KillSwitch**:
An immediate platform-level revocation command that invalidates all active sessions and desktop tokens for a suspended Tenant.
_Avoid_: Force logout, account ban

**TenantOverride**:
A per-Tenant exception to a SubscriptionPlan's default limits or enabled modules, used for custom deals or feature previews.
_Avoid_: Plan bypass, custom hack

**PlanLimit**:
A quantitative capacity ceiling (employees, branches, products, monthly invoices, or devices) defined on a SubscriptionPlan.
_Avoid_: Tier threshold, hard cap

**PlatformInvoice**:
A SaaS subscription billing record issued to a Tenant for plan activation, renewal, proration, or manual payment.
_Avoid_: Tenant receipt, billing entry

**RegisteredDevice**:
A physical desktop or mobile terminal bound to a Tenant by its hardware fingerprint and counted against the SubscriptionPlan device limit.
_Avoid_: Terminal slot, hardware client

**StoreVatRate**:
The per-Tenant VAT percentage configured in store settings and applied by POS, price checker, and invoices.
_Avoid_: Hardcoded 14%, Hardcoded 15%

**StoreVatMode**:
Whether Tenant prices are `inclusive` (VAT embedded) or `exclusive` (VAT added on top). Defaults: EGP exclusive 14%, SAR inclusive 15%.
_Avoid_: Tax style, VAT flag

**ActionPermission**:
A tenant-scoped allow/deny row tying a role to a coarse `action_code` (e.g. `pos.sale`, `settings.manage`), optionally requiring supervisor override.
_Avoid_: ACL bit, page flag

**TrialSignup**:
Public self-serve registration that provisions a Tenant and owner User with `subscription_status=trialing` for `trial_days` without collecting a payment method.
_Avoid_: Demo signup, free forever account

**OnboardingWizard**:
First-login guided flow (`/onboarding`) that collects store identity, currency/VAT, confirms defaults, and optionally creates the first product before marking `tenants.onboarding_completed_at`.
_Avoid_: Setup checklist, welcome tour

**Nova**:
The tenant-facing AI assistant for operational questions, voice commands, OCR drafts, replenishment, and anomaly alerts inside the admin/POS experience.
_Avoid_: Chatbot, rule bot, keyword matcher

**NovaProvider**:
An OpenAI-compatible external model endpoint (base URL, model name, and API key) that Nova calls for language, vision OCR, and voice NLU.
_Avoid_: Gemini-only adapter, hardcoded engine, local keyword engine

**PlatformNovaKey**:
The SuperAdmin-managed default API credential used when a Tenant has not supplied their own key.
_Avoid_: Shared tenant secret, global env-only key

**TenantNovaKey**:
An optional Tenant-owned API credential that overrides PlatformNovaKey for that Tenant's Nova calls.
_Avoid_: BYOK-only mode, merchant OpenAI password

**NovaPlanGate**:
SubscriptionPlan controls that decide whether a Tenant may use Nova and under what usage limits.
_Avoid_: Soft UI hide, honor-system quota

**Brand**:
A first-class, tenant-scoped manufacturer or commercial brand record (`brands` table with logo, slug, and active status) shared by Products and ProductFamilies.
_Avoid_: Free-text brand string, company tag, supplier

**ProductFamily**:
A grouping entity (`product_families` table) that presents related sellable SKUs (e.g., all flavors and sizes of «شيبسي تايجر») as one item in Admin, POS touch grids, and the Storefront without inserting fake non-sellable rows into `products`.
_Avoid_: Parent product row, virtual SKU, `is_parent_group` flag

**ProductAttribute**:
A reusable tenant-scoped variant axis (`product_attributes` + `product_attribute_values`), such as Flavor (`الطعم`) or Size (`الحجم`), assigned uniquely to each member SKU inside a ProductFamily.
_Avoid_: Free-text JSON tag, unit option

**ProductBarcode**:
An entry in the tenant-unique barcode registry (`product_barcodes`, `UNIQUE(tenant_id, barcode)`) pointing to a specific `product_unit_id`, supporting multiple valid barcodes (manufacturer, carton, internal sticker, transition alias) per unit.
_Avoid_: Unconstrained barcode string, duplicate barcode field

**BaseQuantity**:
The canonical stock delta expressed in the SKU's smallest base unit (`quantity * conversion_factor`), persisted on invoice/return items and applied exclusively through `InventoryLedgerService`.
_Avoid_: Raw unit quantity deduction, manual stock math

**AssortedCarton**:
A rare mixed-flavor or multi-SKU carton sold under one barcode. Deferred to a dedicated bundle/kit model (`product_bundles`), never forced into single-SKU `product_units`.
_Avoid_: Mixed `ProductUnit` hack

**ProductFeedback**:
A merchant-submitted platform bug report, feature request, or improvement suggestion stored in `customer_feedbacks` with private-by-default visibility, state-machine triage, priority scoring, separate `feedback_updates` (`public` vs `internal_note`), private image attachments, and an optional two-way Orca triage bridge. Completely distinct from `MaintenanceTicket` (repairing a tenant's customer devices) and `Nova` AI log feedback (thumbs up/down on AI responses).
_Avoid_: Support ticket, MaintenanceTicket, Nova feedback, customer complaint (when referring to platform product reports)

**FeedbackUpdate**:
An append-only timeline entry in `feedback_updates` belonging to a `ProductFeedback` item, strictly partitioned between `public` (visible to the owning merchant and on public items) and `internal_note` (SuperAdmin/internal triage only; never exposed to merchants or public endpoints and never triggers merchant notifications).
_Avoid_: Admin reply blob, mixed comment thread

**FeedbackWebhookEvent**:
An idempotency and replay-protection ledger row in `feedback_webhook_events` keyed by `UNIQUE(direction, event_id)` and `UNIQUE(direction, idempotency_key)` for outbound and inbound Orca triage bridge deliveries.
_Avoid_: Raw webhook log, unchecked callback delivery

