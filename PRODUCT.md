# PRODUCT.md — MUQTARIN-Cashier (مقترن كاشير)

## Register
product

## Purpose
Cloud POS + ERP SaaS for Arabic-speaking retailers. Merchants run checkout, inventory, billing, and storefronts from one tenant-scoped platform; platform operators manage tenants from Super Admin.

## Users
- Cashier (نقطة البيع): fast checkout, shift context, limited admin access
- Store manager: products, sales, settings, reports within their tenant
- Super admin: tenants, plans, themes, platform health

## Brand
- Wordmark: `MUQTARIN-Cashier` / `مقترن كاشير`
- Parent company: MUQTARIN
- Personality: calm authority, retail-practical, trustworthy; pine depth with emerald clarity and gold accents
- Logo: interlocking ribbon loops (Pine + Emerald), no gold, no word in the mark; wordmark beside/below as `MUQTARIN` + `Cashier`

## Anti-references
- Purple-on-white / indigo gradient SaaS clichés
- Cream/sand paper backgrounds as default body
- Stock photo banners and external CDN UI kits
- Decorative motion that blocks tasks
- Reusing مقترن ستور (Muqtarin Store) assets or skills

## Design principles
1. RTL-first with logical CSS properties only
2. Product familiarity over spectacle (Linear/Stripe bar for admin; brand register only on marketing)
3. Server-enforced permissions; UI hiding is secondary
4. Empty and loading states teach the next action
5. Tenant currency and settings drive display; never hardcode SAR/EGP in UI chrome
