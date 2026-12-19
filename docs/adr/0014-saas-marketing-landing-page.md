# 0014. SaaS Marketing Landing Page & Root Domain Routing

Date: 2026-11-23

## Status
Accepted

## Context
MUQTAREN Cashier is designed as a multi-tenant commercial SaaS product serving retail, F&B, supermarkets, and service shops across desktop, mobile, and web. 

Previously, the root URL (`/`) rendered an unauthenticated sample retail storefront (vegetables and flash sales), which did not reflect the platform's nature as an enterprise B2B SaaS system. Prospective merchants visiting the root domain (`casher.app`, `mo7i-cashier.com`, or local development roots) had no view of the software's capabilities, subscription pricing tiers, hardware integrations, or self-serve registration.

## Decision
1. **Root Domain Allocation**: Dedicate the root domain (`/` when no tenant subdomain or custom domain is detected) to the official **MUQTAREN Cashier SaaS Product Landing Page**.
2. **Dynamic Host Resolution in Root Page**: Implement `apps/web/src/app/page.tsx` with edge header inspection (`x-tenant-slug` and `x-tenant-custom-domain`). 
   - When a tenant slug or custom domain header is present, it renders the tenant's customer storefront (`StorefrontHomeView`).
   - When no tenant header is present (root domain), it renders the full `SaaSPlatformLandingPage`.
3. **Comprehensive SaaS Landing Page Architecture**:
   - **SaaSNavbar**: Navigation, product anchors, language/theme toggles, and direct CTAs for merchant portal login and free trial creation.
   - **SaaSHero**: Value proposition headline, immediate CTAs, trust badges, and an interactive multi-platform tabbed showcase (Desktop POS, Cloud ERP, Mobile Cashier).
   - **SaaSTrustPartners**: Regional payment gateways (Mada, Meeza, Paymob, Stripe) and tax compliance certifications (ZATCA Phase 2, ETA).
   - **SaaSCorePillars**: Highlighting key competitive moats (100% offline-first with SQLite SyncQueue, direct ESC/POS hardware control, certified e-invoicing, Nova AI analytics).
   - **SaaSPlatformShowcase**: Explaining the cross-device synergy between Tauri 2 (Rust) desktop, Next.js web, and Expo mobile.
   - **SaaSIndustrySolutions**: Tailored workflows for Restaurants/Cafes, Supermarkets, Retail/Apparel, and Maintenance/Service shops.
   - **SaaSPricing**: Transparent monthly/annual billing tiers (Starter, Growth, Enterprise) with an instant onboarding CTA.
   - **SaaSTestimonials & SaaSFaq**: Evidence-based merchant reviews and an accordion answering hardware, sync, and tax queries.
   - **SaaSFooter**: Ecosystem links, app download references, and sales contact channels.

## Consequences
- Clean separation between B2B merchant acquisition and tenant B2C storefront experiences.
- Aligns with industry standards established by Toast, Square, Foodics, and Daftra.
- Zero breaking changes for existing tenant subdomains or admin portals.
