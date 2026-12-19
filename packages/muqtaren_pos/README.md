# muqtaren_pos

Shared Dart POS domain for Merchant Client Apps (ADR 0025).

- Product / unit DTOs (Laravel `GET /api/products` shape)
- Multi-unit cart + totals
- Tax: tenant `vat_rate` when provided; otherwise **14% exclusive VAT stub** (EGP default from `VatCalculator::defaultsForCurrency`)
- Checkout builds a SalesInvoice-shaped payload and enqueues `invoice_created` via `muqtaren_sync`

Offline demo catalog falls back when the API is unreachable so the UI stays demoable.
