# Spec: Real PDF Invoice Templates System & Extended Store Settings

- **Status:** Proposed for review
- **Date:** 2026-12-28
- **ADR:** [ADR-0033](./adr/0033-pdf-invoice-templates-and-store-branding.md)
- **Domain Glossary:** [GLOSSARY.md](../GLOSSARY.md)

---

## 1. Problem Statement

The current invoicing, printing, and store settings experience across **MUQTAREN Cashier** (`apps/backend` + `apps/web`) relies entirely on browser DOM page printing (`window.print()`) and exposes only minimal store profile fields:

1. **No real PDF generation anywhere in Web or Backend:**
   - `apps/backend/composer.json` has no PDF library and `apps/backend/routes/web.php` has no invoice PDF route.
   - `WhatsAppController::sendInvoice` (`apps/backend/app/Http/Controllers/Api/WhatsAppController.php:364`) dispatches a non-existent URL (`https://cashier.muqtaren.com/invoices/{$invoice->invoice_no}.pdf`).
   - All web screens call `window.print()` directly on the browser page (`admin/pos/page.tsx:2557`, `admin/sales/page.tsx:472,752`, `admin/sales/shift-invoices/page.tsx:259,413`, `admin/sales/returns/page.tsx:471`, `admin/purchases/invoices/page.tsx:299`, `admin/quotations/page.tsx:851`, `admin/reports/reports-dashboard.tsx:190`, `admin/products/catalog/page.tsx:360`).
   - Global `@page { size: 80mm auto; margin: 4mm; }` in `apps/web/src/app/globals.css:325-329` forces thermal `80mm` dimensions even on A4 reports, sales invoices, purchase invoices, and quotations.
2. **Disconnected print settings & missing template customization:**
   - `paperSize` (`80mm | 58mm | A4`) and `printerModel` in `apps/web/src/app/admin/settings/page.tsx:47-48` are persisted only in browser `localStorage` (`casher_pos_printer_settings`) and never read by receipt components.
   - `receipt_footer`, `address`, `commercial_register`, and `phone` are persisted by `StoreSettingsController` (`apps/backend/app/Http/Controllers/Api/StoreSettingsController.php:100-106`), yet `PosThermalReceipt` (`apps/web/src/components/pos/PosThermalReceipt.tsx:191-195`) ignores them and renders hardcoded footer text (`شكراً لتعاملكم معنا` / `MUQTAREN Cashier`).
   - Merchants have no way to create, customize, preview, or switch templates per document type (POS thermal, A4 sales, returns, purchases, quotations, maintenance slips, reports).
3. **Incomplete `/admin/settings` for Logos, Policies & Storefront Data:**
   - Storefront pages already exist for `/privacy`, `/terms`, `/return-policy`, `/about`, and `/contact` (`apps/web/src/app/(storefront)/...`), but display hardcoded fallback copy because `/admin/settings` lacks fields for logos, official stamp/signature, store bio, social links, working hours, contact email/WhatsApp, privacy policy, terms & conditions, return/exchange policy, shipping policy, and warranty terms.
   - `MediaController::upload` (`apps/backend/app/Http/Controllers/Api/MediaController.php:24`) already accepts `folder=logos` per tenant, ready to be wired into `/admin/settings`.

---

## 2. Solution Overview

Deliver two tightly integrated capabilities across **Laravel (`apps/backend`)** and **Next.js (`apps/web`)**:

1. **Extended Store Identity, Branding, Contact & Legal Policies (`/admin/settings`):**
   - Upgrade `/admin/settings` into a structured, multi-tab control center covering Brand Logos & Stamp, Tax & Business Profile, Contact & Social Channels, Legal & Storefront Policies, and Invoice Defaults.
   - Expose all fields cleanly through `StoreSettingsController` (for Admin/PDF) and `PublicStorefrontController` (for public Storefront pages `/privacy`, `/terms`, `/return-policy`, `/about`, `/contact`, footer, and header).
2. **Real PDF Engine & Dedicated Template Studio (`/admin/settings/invoice-templates`):**
   - Introduce `invoice_templates` (tenant-scoped + platform presets) supporting distinct customizable templates for every document type (`pos_receipt`, `sales_invoice`, `sales_return`, `purchase_invoice`, `purchase_return`, `quotation`, `maintenance_receipt`, `z_report`, `financial_report`).
   - Provide a **Hybrid Template Customizer**: Schema-driven Visual Editor with instant Live Preview (`58mm`, `80mm`, `A5`, `A4`) plus optional Safe Custom HTML/CSS mode (`{{variable}}` placeholders).
   - Build a server-side PDF pipeline (`DocumentDataBuilder` → `InvoiceTemplateRenderer` → `PdfRendererInterface` with Gotenberg/Chromium primary + mPDF fallback) producing real downloadable and directly printable `.pdf` files, and fixing WhatsApp invoice PDF links via signed public tokens.
   - Replace every `window.print()` call on admin pages with unified PDF Print/Download/Preview actions.

---

## 3. Database Schema & Storage

### 3.1 Extended Store Profile & Policies (`tenants` + `tenant_settings`)

To keep the `tenants` table lean and preserve backward compatibility with existing `StoreSettingsController` consumers (including Flutter `muqtaren_api`), add a dedicated `store_settings_json` (or structured columns/keys inside a new `tenant_store_profiles` table linked `1:1` to `tenants` — **recommended: `tenant_store_profiles` table** to keep `tenants` clean and support clean validation & indexing):

#### Table: `tenant_store_profiles`

| Column | Type | Notes |
|---|---|---|
| `id` | `bigIncrements` | PK |
| `tenant_id` | `foreignId` | `UNIQUE`, FK `tenants` (`cascadeOnDelete`) |
| `store_name_en` | `string(255)` nullable | English store name for bilingual invoices & storefront |
| `tagline` | `string(255)` nullable | Short brand slogan |
| `about_us` | `text` nullable | Storefront `/about` content |
| `primary_color` | `string(20)` default `'#0F4C3A'` | Storefront & A4 invoice accent color |
| `secondary_color` | `string(20)` default `'#F6C667'` | Optional accent color |
| `logos_json` | `json` nullable | `{ logo_primary, logo_dark, logo_thermal, favicon, official_stamp, signature_image, storefront_cover }` |
| `contact_json` | `json` nullable | `{ support_email, whatsapp_number, secondary_phone, city, postal_code, map_url, working_hours, social: { instagram, tiktok, x, facebook, snapchat, youtube } }` |
| `policies_json` | `json` nullable | `{ privacy_policy, terms_conditions, return_policy, return_policy_summary, shipping_policy, warranty_policy }` |
| `invoice_prefs_json` | `json` nullable | `{ invoice_prefix, quotation_prefix, return_prefix, default_qr_mode, auto_open_pdf_after_pos_sale, default_copies }` |
| `timestamps` | | |

*Compatibility sync:* `StoreSettingsController` continues accepting and returning top-level `store_name`, `phone`, `address`, `tax_number`, `commercial_register`, `receipt_footer`, `currency`, `vat_rate`, `vat_mode`, while also reading/writing `tenant_store_profiles` (and keeping `$tenant->logo` synced with `logos_json['logo_primary']` for `PublicStorefrontController`).

---

### 3.2 `invoice_templates`

| Column | Type | Notes |
|---|---|---|
| `id` | `bigIncrements` | PK |
| `tenant_id` | `foreignId` nullable | `NULL` = platform preset; non-null = tenant template (`cascadeOnDelete`) |
| `document_type` | `string(40)` | `pos_receipt \| sales_invoice \| sales_return \| purchase_invoice \| purchase_return \| quotation \| maintenance_receipt \| z_report \| financial_report` |
| `name` | `string(120)` | Template display name (e.g., `فاتورة ضريبية احترافية A4`) |
| `description` | `string(255)` nullable | Short description shown in template gallery |
| `paper_size` | `string(16)` | `58mm \| 80mm \| A5 \| A4` |
| `orientation` | `string(16)` default `'portrait'` | `portrait \| landscape` |
| `layout_key` | `string(40)` default `'classic'` | `classic \| modern \| compact \| zatca_standard \| custom_html` |
| `language_mode` | `string(16)` default `'ar'` | `ar \| en \| bilingual` |
| `config_json` | `json` | Structured visual customization schema (see §4) |
| `custom_html` | `longText` nullable | Used only when `layout_key = 'custom_html'` |
| `custom_css` | `longText` nullable | Scoped CSS when `layout_key = 'custom_html'` |
| `is_system_preset` | `boolean` default `false` | Read-only starter template (`tenant_id = null`); cloned when customized |
| `is_default` | `boolean` default `false` | Default template for `(tenant_id, document_type)` |
| `is_active` | `boolean` default `true` | Available in print selector |
| `created_by` | `foreignId` nullable | FK `users` (`nullOnDelete`) |
| `timestamps` | | |

- **Indexes:** `INDEX (tenant_id, document_type, is_default)`, `INDEX (is_system_preset, document_type)`.
- **Tenant Default Guarantee:** At most one `is_default = true` per `(tenant_id, document_type)` enforced transactionally in `InvoiceTemplateService::setDefault()`. If a tenant has no custom default yet, resolution falls back to the platform preset for that `document_type`.

---

### 3.3 Public PDF Share Tokens (`document_share_tokens` or signed columns)

To fix `WhatsAppController::sendInvoice` and allow customers to download their invoice PDF securely without guessing sequential invoice numbers:

- Add nullable `public_token` (`string(64)`, unique) on `sales_invoices` (backfilled lazily on first share/print, or generated on `store()`).
- Public endpoint `GET /api/public/invoices/{public_token}.pdf` streams the real generated PDF using the tenant's active default template for `sales_invoice` (or `pos_receipt` if configured as default).

---

## 4. Template Configuration Schema (`config_json`)

Every visual template stores a validated JSON payload with safe defaults:

```json
{
  "branding": {
    "show_logo": true,
    "logo_variant": "auto",
    "logo_height_px": 56,
    "logo_position": "center",
    "accent_color": "#0F4C3A",
    "text_color": "#0F172A",
    "muted_color": "#475569",
    "font_family": "cairo",
    "base_font_size_px": 12
  },
  "page": {
    "margin_top_mm": 6,
    "margin_right_mm": 6,
    "margin_bottom_mm": 6,
    "margin_left_mm": 6,
    "show_watermark": false,
    "watermark_text": ""
  },
  "header": {
    "title_ar": "فاتورة ضريبية مبسطة",
    "title_en": "Simplified Tax Invoice",
    "show_store_name": true,
    "show_branch": true,
    "show_tax_number": true,
    "show_commercial_register": true,
    "show_address": true,
    "show_phone": true,
    "show_email": false
  },
  "meta": {
    "show_document_number": true,
    "show_date_time": true,
    "show_cashier": true,
    "show_party_name": true,
    "show_party_phone": true,
    "show_party_address": false,
    "show_party_tax_number": false,
    "show_payment_method": true,
    "show_source": false
  },
  "items_table": {
    "show_index": true,
    "show_sku_barcode": false,
    "show_unit": true,
    "show_quantity": true,
    "show_unit_price": true,
    "show_discount": true,
    "show_tax_column": false,
    "show_line_total": true,
    "show_item_notes": true
  },
  "totals": {
    "show_subtotal": true,
    "show_discount": true,
    "show_delivery_fee": true,
    "show_tax_breakdown": true,
    "show_grand_total": true,
    "show_amount_in_words": false,
    "show_paid_and_change": true,
    "show_remaining_credit": true
  },
  "codes": {
    "qr_mode": "auto",
    "qr_size_px": 96,
    "show_document_barcode": true
  },
  "footer": {
    "show_receipt_footer": true,
    "custom_footer_note": "",
    "show_return_policy_summary": true,
    "show_terms": false,
    "show_stamp": false,
    "show_signatures": false,
    "signature_left_label": "توقيع العميل / المستلم",
    "signature_right_label": "توقيع المحاسب / البائع"
  }
}
```

### QR Code Modes (`codes.qr_mode`)
- `zatca_tlv`: Encodes Saudi ZATCA Phase 1 TLV tags `(1: Seller Name, 2: VAT Number, 3: ISO-8601 Timestamp, 4: Invoice Total with VAT, 5: VAT Amount)` as Base64 QR SVG.
- `public_url`: Encodes the public invoice/tracking URL (e.g., `/invoices/{public_token}` or `/track/{ticket_number}`).
- `auto`: Uses `zatca_tlv` on sales/return invoices when `tax_number` is configured, and `public_url` otherwise (e.g., maintenance tickets, quotations, non-VAT stores).
- `none`: Hides QR code.

---

## 5. Backend PDF Pipeline Architecture (`apps/backend`)

### 5.1 Services

1. **`App\Services\Printing\DocumentDataBuilder`**
   - Normalizes any supported `document_type` + `id` (scoped strictly via `TenantScope`) into a uniform `PrintableDocumentData` DTO:
     - `store` (name, name_en, phone, email, address, tax_number, commercial_register, logos as local `data:` URIs or verified local disk paths so renderer never hits network timeouts, stamp/signature, policies)
     - `document` (number, title, type, status, issued_at, cashier/creator, branch, warehouse, payment_method, notes, validity/warranty dates)
     - `party` (customer / supplier name, phone, address, tax_number)
     - `items` (sku, barcode, name, unit, quantity, unit_price, discount, tax, total, meta like `customer_identifier`)
     - `totals` (subtotal, discount, delivery_fee, vat_rate, vat_mode, tax_amount, grand_total, paid, change, remaining, split cash/card breakdown)
     - `codes` (ZATCA TLV string, public URL, SVG QR data URI, Code128 SVG barcode data URI)
     - `report_sections` (for `z_report` and `financial_report` summary tables/KPIs)

2. **`App\Services\Printing\InvoiceTemplateRenderer`**
   - Resolves the template (`?template_id=` if provided & belongs to tenant/presets, else tenant default for `document_type`, else system preset).
   - **Standard layouts (`classic`, `modern`, `compact`, `zatca_standard`):** Renders structured Blade views under `resources/views/printing/` styled specifically for `58mm`, `80mm`, `A5`, and `A4` with embedded local Arabic fonts (`Cairo` / `IBM Plex Sans Arabic`).
   - **Custom HTML mode (`custom_html`):** Runs a strict **Mustache-like token & loop compiler** (`{{store.name}}`, `{{invoice.total}}`, `{{#items}}...{{/items}}`, `{{#if ...}}`) with HTML-escaped values, strict CSS scoping, and XSS sanitization (no `<script>`, no external `<iframe>`, no remote SSRF URLs — images restricted to tenant media / `data:` URIs).

3. **`App\Services\Printing\Contracts\PdfRendererInterface`**
   - `render(string $html, PdfRenderOptions $options): string` (returns binary PDF bytes).
   - **`GotenbergPdfRenderer` (Primary Production Driver):** Posts self-contained HTML + assets to `GOTENBERG_URL` (`/forms/chromium/convert/html`) with exact `@page` width/height (`58mm`, `80mm`, `A5`, `A4`), zero browser chrome overhead per request, and `printBackground: true`.
   - **`ChromiumPdfRenderer` (Optional Local/VPS CLI Driver):** Uses `spatie/browsershot` or local headless Chromium/Playwright when `PDF_DRIVER=chromium`.
   - **`MpdfPdfRenderer` (Zero-Dependency Fallback Driver):** Used automatically in tests or environments without Chromium/Gotenberg (`PDF_DRIVER=mpdf`).

4. **Security & Performance:**
   - **SSRF Protection:** All logos/stamps stored locally on `public` disk are read directly from `Storage::disk('public')` and embedded as base64 `data:` URIs during rendering. Remote `http(s)://` URLs are rejected inside `custom_html`.
   - **Caching / Speed:** Thermal POS PDFs should render in `< 300ms` via persistent Gotenberg Chromium worker.

---

## 6. API Contract

### 6.1 Extended Store Settings (`/api/store/settings`)
- `GET /api/store/settings`: Returns existing fields + `store_profile` (`store_name_en`, `tagline`, `about_us`, `primary_color`, `secondary_color`, `logos`, `contact`, `policies`, `invoice_prefs`).
- `PATCH /api/store/settings`: Validates and updates any subset of existing fields + `store_profile` groups. Syncs `tenants.logo` with `logos.logo_primary` and updates `PublicStorefrontController`.
- **Uploads:** Reuse `POST /api/media/upload` with `folder=logos` (add `svg` or keep `png/webp/jpg/avif` validation + optional `folder=stamps` or store stamps under `logos`).

### 6.2 Public Storefront (`/api/storefront/home`)
- Include `store.logos`, `store.contact`, `store.policies`, `store.about_us`, `store.tagline` in `PublicStorefrontController::home()` so Storefront `/privacy`, `/terms`, `/return-policy`, `/about`, `/contact`, and layout header/footer display live merchant settings.

### 6.3 Invoice Templates (`/api/invoice-templates`)
- `GET /api/invoice-templates?document_type=...`: Lists tenant templates + platform presets grouped by `document_type`.
- `POST /api/invoice-templates`: Create new template (or clone from a preset via `preset_id`).
- `GET /api/invoice-templates/{id}`: Show single template config.
- `PATCH /api/invoice-templates/{id}`: Update template (`name`, `paper_size`, `orientation`, `layout_key`, `language_mode`, `config_json`, `custom_html`, `custom_css`, `is_active`). Rejects mutating `is_system_preset = true` rows directly (returns `403` prompting clone).
- `POST /api/invoice-templates/{id}/clone`: Clone any preset or tenant template into a new editable tenant template.
- `POST /api/invoice-templates/{id}/set-default`: Set as default for its `document_type`.
- `DELETE /api/invoice-templates/{id}`: Delete non-preset template (cannot delete the sole active default without reassigning or falling back to preset).
- `POST /api/invoice-templates/preview-html`: Accepts unsaved draft `config_json` / `custom_html` + `document_type` (+ optional sample `document_id`) and returns compiled self-contained preview HTML for instant Live Preview in the builder.
- `POST /api/invoice-templates/preview-pdf`: Accepts unsaved draft template and streams an actual test `.pdf` file.

### 6.4 Unified PDF Generation & Printing
- `GET /api/print/{documentType}/{id}/pdf`:
  - Query params: `template_id` (optional), `download=1` (`Content-Disposition: attachment` vs `inline`), `copies` (optional).
  - Increments `print_count` on `sales_invoices` when `documentType === 'sales_invoice' || 'pos_receipt'`.
  - Streams `application/pdf` binary.
- `POST /api/print/report/pdf`:
  - Accepts report `suite`, `from_date`, `to_date`, `template_id`, and filtered payload / server-recomputed report data, returning `application/pdf`.
- `GET /api/public/invoices/{token}.pdf`:
  - Unauthenticated rate-limited route streaming the customer invoice PDF for WhatsApp links and invoice sharing.
- **WhatsApp Fix:** Update `WhatsAppController::sendInvoice` (`apps/backend/app/Http/Controllers/Api/WhatsAppController.php:362-364`) to ensure `$invoice->public_token` exists and send `{API_BASE_PUBLIC}/public/invoices/{$invoice->public_token}.pdf`.

---

## 7. Frontend Architecture (`apps/web`)

### 7.1 Dedicated Page: `/admin/settings/invoice-templates`
- **Navigation:** Added to `AppSidebar` (`apps/web/src/components/app-sidebar.tsx`) under Settings (and linked from `/admin/settings` and print modals).
- **Layout (Split Studio):**
  - **Top Bar:** Document Type tabs (`فواتير الكاشير POS`, `فواتير المبيعات A4`, `مرتجعات المبيعات`, `فواتير المشتريات`, `مرتجعات المشتريات`, `عروض الأسعار`, `إيصالات الصيانة`, `تقارير الوردية والتقارير المالية`), Template selector/cloner, "تعيين كافتراضي", "تصدير PDF تجريبي", "حفظ التعديلات".
  - **Right Panel (Controls):**
    - Mode switcher: **التخصيص المرئي (Visual Builder)** vs **تعديل الكود المتقدم (Custom HTML/CSS)**.
    - Accordion sections matching `config_json`: الورق والاتجاه (`58mm / 80mm / A5 / A4`)، الهوية والشعار والألوان، الترويسة، بيانات الفاتورة والطرف الثاني، أعمدة جدول الأصناف، الإجماليات والضريبة، رمز QR والباركود، التذييل والختم والتوقيعات.
  - **Left Panel (Live Preview):**
    - Real-time scaled frame (`58mm`, `80mm`, `A5`, `A4`) rendered from `/api/invoice-templates/preview-html` (debounced) or instant client-side preview + button to inspect the **Actual Server PDF**.

### 7.2 Upgraded `/admin/settings`
- Clean tabbed UI preserving all existing `data-tour` attributes (`settings-identity-section`, `settings-tax-section`, `settings-save-btn`):
  1. **البيانات الأساسية والضريبة** (Currency, VAT rate/mode, Store Name AR/EN, Tax Number, Commercial Register, Invoice Prefixes)
  2. **الشعارات والهوية والختم** (Upload zones using `/api/media/upload?folder=logos` for Primary Logo, Dark Logo, Thermal Logo, Favicon, Official Stamp/Signature, Brand Colors, About Us)
  3. **التواصل والفروع والسوشيال** (Support Email, Phone, WhatsApp, Address, Map URL, Working Hours, Social links)
  4. **السياسات والشروط** (Privacy Policy, Terms & Conditions, Return Policy + Invoice Return Summary, Shipping Policy, Warranty Terms)
  5. **إعدادات الطباعة والذكاء الاصطناعي** (Default QR mode, Auto-print after POS checkout, Link to `/admin/settings/invoice-templates`, plus existing Nova BYOK & Serper settings)

### 7.3 Unified PDF Printing in Web (`apps/web/src/lib/pdf-print.ts` & `<PdfPrintModal />`)
- **Zero `window.print()` on app pages:** Remove global `@page { size: 80mm auto; }` hack from `globals.css` once migrated.
- Provide two seamless actions everywhere (`POS`, `Sales`, `Shift Invoices`, `Sales Returns`, `Purchases`, `Purchase Returns`, `Quotations`, `Maintenance`, `Shift Closing`, `Reports`):
  1. **طباعة PDF مباشرة (`printPdfDocument`):** Fetches `/api/print/{type}/{id}/pdf` as `Blob`, loads the `application/pdf` object URL into a hidden `iframe` (`type="application/pdf"`), and triggers `iframe.contentWindow.print()` on the PDF document itself (never the web page!).
  2. **معاينة / تحميل / تبديل القالب (`<PdfPrintModal />`):** Shows the embedded PDF preview, template dropdown (so the user can switch between `80mm` and `A4` on the fly!), "تحميل ملف PDF", and "إرسال عبر واتساب".
- In `PosReceiptModal` (`apps/web/src/components/pos/PosReceiptModal.tsx`): Replace `طباعة 80mm` (`window.print()`) with **طباعة الفاتورة (PDF)** + **تحميل PDF** + optional template selector (`80mm` / `A4`).

### 7.4 Dynamic Storefront Pages
- Update `StorefrontProvider` and `/privacy`, `/terms`, `/return-policy`, `/about`, `/contact` to render merchant-configured policies, contact info, social links, and logos when set, gracefully falling back to the current default copy when left blank.

---

## 8. Phased Execution Plan & Verification

| Phase | Scope | Key Deliverables |
|---|---|---|
| **Phase 1: Store Settings & Storefront Binding** | Backend + Web Settings + Storefront | `tenant_store_profiles` migration & model, `StoreSettingsController` expansion, `PublicStorefrontController` payload, tabbed `/admin/settings` with logo/stamp uploaders & policies editor, dynamic `/privacy`, `/terms`, `/return-policy`, `/about`, `/contact`. |
| **Phase 2: PDF Engine & Template Studio** | Backend PDF Core + `/admin/settings/invoice-templates` | `invoice_templates` migration + system preset seeder (all 9 document types), `DocumentDataBuilder`, `InvoiceTemplateRenderer` (presets + safe custom HTML), `PdfRendererInterface` (Gotenberg/Chromium + mPDF fallback), `InvoiceTemplateController`, `PrintController`, dedicated `/admin/settings/invoice-templates` studio UI. |
| **Phase 3: Cutover Across All Modules & WhatsApp** | Replace all `window.print()` + Public PDF Share | `<PdfPrintModal />` + `printPdfDocument()`, wire into POS, Sales, Shift Invoices, Returns, Purchases, Quotations, Maintenance, Z-Report, Reports; implement `public_token` + `GET /api/public/invoices/{token}.pdf` and fix `WhatsAppController::sendInvoice`; remove `globals.css` `@page 80mm` override. |
| **Phase 4: Deployment & Verification** | Docker/VPS Gotenberg + Automated Tests | Gotenberg setup in `deploy/`, PHPUnit feature tests (template CRUD, tenant isolation, ZATCA TLV encoding, PDF binary magic `%PDF-`, XSS sanitization in custom HTML, public token), Next.js typecheck/build & E2E verification. |

### Acceptance Criteria
1. Clicking Print on **any** screen (POS, Sales, Returns, Purchases, Quotations, Maintenance, Z-Report, Reports) generates and prints/downloads a real `.pdf` file (`%PDF-1.x`), never the host web page.
2. Each tenant can maintain distinct templates per document type (`pos_receipt`, `sales_invoice`, `purchase_invoice`, etc.), switch paper sizes (`58mm`, `80mm`, `A5`, `A4`), customize visibility/colors/QR/logos/footer, or author custom HTML/CSS, with live preview.
3. Updating logos, stamp, contact info, or legal policies in `/admin/settings` reflects immediately on both the public Storefront pages and generated PDF documents.
4. `WhatsAppController::sendInvoice` attaches a valid, working public `.pdf` URL for the invoice.
5. Zero regressions in existing `apps/backend` tests, `apps/web` `typecheck`/`build`, and Flutter `muqtaren_api` store settings contracts.
