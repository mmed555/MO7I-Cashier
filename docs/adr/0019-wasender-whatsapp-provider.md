# ADR 0019 — WasenderAPI as WhatsApp provider

## Context

Merchant WhatsApp automation (sessions, QR pairing, send, campaigns) was stubbed behind `baileys` / `evolution` / `meta_cloud` with fake QR strings and fake message IDs. Operators need a real linking + send path. WasenderAPI was approved as the first production provider (REST sessions, QR, send-message, signed webhooks).

## Options considered

1. Keep stubs only and document a future Baileys sidecar.
2. Hard-code WasenderHTTP calls inside `WhatsAppController`.
3. Introduce a provider seam (`WhatsAppProvider` + factory) with `WasenderProvider` as the first real adapter; keep stubs for local simulation.

## Decision

Option 3. Config lives in `config/whatsapp.php` (`WASENDER_*` env). Session rows store `external_session_id` and encrypted `provider_meta` (api_key, webhook_secret). Public webhook: `POST /api/webhooks/wasender/{sessionId}` verified via `X-Webhook-Signature`. Merchant hub defaults new sessions to `wasender` and requires an international phone number for that provider.

## Consequences

- Real send/QR requires `WASENDER_PERSONAL_ACCESS_TOKEN` and a reachable `APP_URL` for webhooks.
- Stub providers remain for offline demos; they do not call Wasender.
- Future Baileys/Evolution/Meta adapters implement the same interface without controller rewrites.
- Secrets never leave the API JSON (`provider_meta` is `$hidden`).
