# ADR-0035: ProductFeedback Domain & Two-Way Orca Triage Bridge

- **Status:** Accepted
- **Date:** 2027-01-01
- **Related Spec:** `product-feedback-orca-bridge.md` (v2 — owner decisions Q1–Q13 + leadership reviews)
- **Related Scope:** `apps/backend` (`customer_feedbacks`, `feedback_updates`, `feedback_attachments`, `feedback_webhook_events`, `FeedbackController`, `PublicFeedbackController`, `OrcaFeedbackCallbackController`, `DispatchFeedbackToOrcaJob`, `SafeWebhookUrlValidator`, `FeedbackTransitionService`, `FeedbackPriorityCalculator`, `ProductFeedbackPolicy`), `apps/web` (`middleware.ts`, `/admin/feedback`, `/feedback`, `/super-admin/feedbacks`)

---

## 1. Context

`MO7I-Cashier` already shipped a minimal `CustomerFeedback` + `FeedbackVote` table and `/super-admin/feedbacks` screen, but several architectural and security gaps prevented using it as the platform's end-to-end bug/feature triage pipeline connected to Orca:

1. **Cross-tenant read exposure:** `TenantScope` explicitly exempted `api/feedbacks` and `api/feedbacks/*`, and `GET /api/feedbacks` had no `auth:sanctum` middleware — exposing tenant records without authentication.
2. **Flat reply & status model:** A single nullable `admin_reply` column could not separate private internal triage notes (`internal_note`) from merchant-visible replies (`public`), nor prevent `internal_note` leakage or unintended merchant notifications.
3. **No structured triage or priority scoring:** Legacy `type` (`bug`, `feature`, `feature_request`, `suggestion`, `general`) and `status` (`pending`, `reviewed`, `in_progress`, `completed`, `rejected`) lacked a strict state machine, concurrency locking, duplicate cycle protection, severity/effort fields, or multi-tenant reach weighting.
4. **No safe attachment or diagnostic context pipeline:** Merchants could not attach screenshots or sanitized browser/route context without risking SVG XSS, EXIF/GPS leaks, image bombs, or query-string token exposure.
5. **No automated two-way Orca triage bridge:** New/reopened/escalated feedback needed to reach Orca (`webhook.call`) safely without SSRF exposure, and Orca callbacks needed strict replay protection, independent HMAC signing, and human-only visibility gates.

`ProductFeedback` is strictly distinct from `MaintenanceTicket` (repairing a merchant's end-customer devices) and `Nova` AI response feedback (thumbs up/down on AI logs).

---

## 2. Options Considered

### A. Outbound Webhook Authentication (`MO7I-Cashier → Orca webhook.call`)
1. **Header HMAC (`X-MO7I-Signature`) verified inside Orca automation:**
   - **Rejected:** Verified against `orca automations trigger-options` — Orca strips authentication/signature headers before passing `webhook.call` payloads into the automation run. Relying on a header signature would give a false sense of security.
2. **HTTPS URL secrecy + strict SSRF guard (Adopted):**
   - Store the secret Orca automation URL (`ORCA_WEBHOOK_URL`) encrypted in `SystemSetting` (`is_secret=true`) with rotation support (fallback to env `ORCA_WEBHOOK_URL` / `config('services.orca.webhook_url')`).
   - Enforce `SafeWebhookUrlValidator`: `https://` only, optional `ORCA_WEBHOOK_ALLOWED_HOSTS` allowlist, block raw IP literals and any host whose DNS resolution returns private/loopback/link-local/reserved IPs (including `169.254.169.254`), `allow_redirects => false`, `connectTimeout(3)`, `timeout(8)`.
   - Dispatch only on `feedback.created`, `feedback.reopened`, and manual `feedback.escalated` (never on votes or internal notes). When unset, mark `webhook_status='skipped'` without failing creation.

### B. Inbound Callback Authentication (`Orca → MO7I-Cashier`)
1. **Shared secret with outbound URL or Sanctum user token:**
   - **Rejected:** Violates blast-radius separation and grants broader API privileges than needed.
2. **Independent HMAC-SHA256 + Timestamp Window + Replay Table + Role Cap (Adopted):**
   - Endpoint: `POST /api/integrations/orca/feedback-callback` (CSRF-exempt, `60/min` IP throttle, `64KB` max body).
   - Separate secret `ORCA_CALLBACK_HMAC_SECRET` (`fail-closed`: `503` if unconfigured, `401` if missing/invalid signature or timestamp drift `> ±5 min`).
   - Canonical signed string: `"{X-MO7I-Timestamp}.{raw_body}"` verified via `hash_equals()`.
   - Deduplication: `feedback_webhook_events` with `UNIQUE(direction, event_id)` and `UNIQUE(direction, idempotency_key)` — replays return `200` with no duplicate updates or notifications.
   - Least privilege (`orca_agent`): forbidden from changing `visibility` to `public` (human-only SuperAdmin decision), forbidden from reopening terminal states (`shipped`/`rejected`/`duplicate`), forced `author_type='orca_agent'`, and rejects stale timestamps that would overwrite a newer SuperAdmin status change.

### C. Feedback Visibility & Replies
1. **Public-by-default board with single `admin_reply` field:**
   - **Rejected:** Risks publishing sensitive merchant bugs/PII and leaking internal triage notes.
2. **Private-by-default + Separate `feedback_updates` + Allowlist `PublicFeedbackResource` (Adopted):**
   - Every new and historical feedback starts as `visibility='private'`. Only a human SuperAdmin can promote to `public` (recorded in `AuditLog`).
   - Legacy `admin_reply` values are migrated into initial `public` rows in `feedback_updates` (kept temporarily on `customer_feedbacks` only for backward-compatible reading).
   - Model exposes separate relations: `publicUpdates()` vs `allUpdates()` so eager loading never leaks `internal_note`.
   - `NotificationDispatcher` fires strictly on status changes and `public` updates — zero notifications on `internal_note`.

---

## 3. Decision

### 3.1 Enums & Data Model (PostgreSQL-compatible)
- `FeedbackType`: `bug` | `feature_request` | `improvement` (legacy `feature`/`suggestion` → `feature_request`, `general` → `improvement`).
- `FeedbackStatus`: `pending` | `triaged` | `planned` | `in_progress` | `shipped` | `rejected` | `duplicate` (legacy `reviewed` → `triaged`, `completed` → `shipped`).
- `FeedbackVisibility`: `private` | `public`.
- `FeedbackImpactArea`: `pos` | `inventory` | `accounting` | `storefront` | `reports` | `billing` | `settings` | `other`.
- `FeedbackSeverity` (nullable, `bug` only): `blocker` | `major` | `minor`.
- `FeedbackPriority` (manual triage): `critical` | `high` | `medium` | `low`.
- `FeedbackEffort` (nullable): `xs` | `s` | `m` | `l` | `xl`.
- `FeedbackWebhookStatus`: `pending` | `sent` | `failed` | `skipped`.
- `FeedbackUpdateVisibility`: `public` | `internal_note`.
- `FeedbackAuthorType`: `merchant` | `staff` | `orca_agent` | `system`.

Tables added/extended:
- `customer_feedbacks` (extended additively with indexes `(visibility, status, priority_score)`, `(tenant_id, status, id)`, `duplicate_of_id`).
- `feedback_updates` (indexed `(feedback_id, visibility, created_at)`).
- `feedback_attachments` (private disk UUID path, sanitized name, dimensions, MIME).
- `feedback_webhook_events` (`UNIQUE(direction, event_id)`, `UNIQUE(direction, idempotency_key)`).
- `feedback_votes` (existing `UNIQUE(feedback_id, user_id)`, atomically updates `votes_count` and denormalized `unique_tenants_count`).

### 3.2 State Machine (`FeedbackTransitionService`)
All status changes execute inside `DB::transaction()` with `lockForUpdate()`:

| From | Allowed To | Actor Restriction |
|---|---|---|
| `pending` | `triaged`, `duplicate`, `rejected` | `super_admin`, `orca_agent` |
| `triaged` | `planned`, `in_progress`, `duplicate`, `rejected` | `super_admin`, `orca_agent` |
| `planned` | `in_progress`, `duplicate`, `rejected`, `triaged` | `→ triaged` is `super_admin` only |
| `in_progress` | `shipped`, `planned`, `rejected`, `duplicate` | `→ planned` is `super_admin` only |
| `shipped`, `rejected`, `duplicate` | `triaged` (explicit reopen) | `super_admin` only |

`duplicate_of_id` invariants: cannot equal `self.id`, cannot form a cycle (`A → B → A`), target cannot itself be `duplicate`. On public endpoints, `duplicate_of_public_id` is `null` if the target is `private`.

### 3.3 Priority Score Formula (`FeedbackPriorityCalculator`)
Stored as `decimal(10, 2)`:

- `severity_weight`: `blocker = 5.0`, `major = 3.0`, `minor = 1.0`, non-`bug` or `null = 2.0`
- `reach = max(1, unique_tenants_count)` (reporter counts as at least 1 so new blockers never score `0`)
- `effort_divisor`: `xs = 0.5`, `s = 1.0`, `m = 2.0`, `l = 4.0`, `xl = 8.0`, `null = 2.0`
- `priority_score = round((severity_weight * reach) / effort_divisor, 2)`

### 3.4 REST API Contract
- **Public (unauthenticated, `60/min` IP, strict allowlist Resource, zero PII):**
  - `GET /api/public/feedbacks` (`type`, `status`, `impact_area`, `q`, `sort=impact|tenants|newest`, `page`, `per_page<=50`)
  - `GET /api/public/feedbacks/{id}` (`404` for any `private` item; includes `public_updates` only)
- **Merchant (`auth:sanctum`, `TenantScope` enforced, `ProductFeedbackPolicy`):**
  - `GET /api/feedbacks` (tenant-isolated list)
  - `POST /api/feedbacks` (`5/hour` per user; JSON or multipart up to 3 images ≤5MB, PNG/JPG/WebP, SVG forbidden, `finfo` + `getimagesize`, dimension cap `<=4096×4096`, EXIF strip re-encode when GD/Imagick loaded, UUID on private disk, rollback cleanup; sanitized `context_json` ≤4KB)
  - `GET /api/feedbacks/{id}` (owner tenant or SuperAdmin; `publicUpdates()`, attachments, `context_json`)
  - `POST /api/feedbacks/{id}/vote` (`20/min` per user; allowed on `public` items across tenants or same-tenant `private` items; `404` on other-tenant `private` items)
  - `GET /api/feedbacks/{id}/attachments/{attId}` (authorized Policy check; `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`, `Cache-Control: private, no-store`, sanitized `Content-Disposition: inline`)
- **SuperAdmin (`auth:sanctum`, `super_admin`):**
  - `GET /api/super-admin/feedbacks` (filters + sorting + pagination)
  - `GET /api/super-admin/feedbacks/{id}` (`allUpdates()`, attachments, `context_json`, `webhook_*`)
  - `PATCH|PUT /api/super-admin/feedbacks/{id}`
  - `POST /api/super-admin/feedbacks/{id}/updates` (`internal_note` default or `public`)
  - `POST /api/super-admin/feedbacks/{id}/resend-webhook` (`10/min` per admin; `AuditLog`)
  - `DELETE /api/super-admin/feedbacks/{id}`
- **Integration (HMAC only, CSRF-exempt, `60/min` IP, `64KB` body cap):**
  - `POST /api/integrations/orca/feedback-callback`

### 3.5 Web Host Isolation
`feedback` and `roadmap` are added to `RESERVED_SUBDOMAIN_LABELS` in `apps/web/src/middleware.ts`, and `/feedback` is restricted to Platform Hosts (never rendered as a Tenant Storefront page under `{slug}.muqtaren.com`).

---

## 4. Consequences

### Positive
- Closes the unauthenticated cross-tenant `GET /api/feedbacks` exposure immediately.
- Enforces human-only promotion to `public`, preventing accidental leakage of merchant data or internal notes.
- Protects both webhook directions against SSRF, replay attacks, timestamp drift, stale overwrites, and prompt-injection payloads.
- Reuses existing `SystemSetting`, `AuditLogService`, `NotificationDispatcher`, `local` private disk, and MUQTAREN `--mq-*` UI tokens with zero new npm or Composer dependencies.

### Tradeoffs & Deferred Work
- Outbound `webhook.call` relies on HTTPS URL secrecy + SSRF guards because Orca strips auth/signature headers before run execution.
- Live Orca automation creation (`T6`), secret provisioning (`ORCA_WEBHOOK_URL`, `ORCA_CALLBACK_HMAC_SECRET`), and Flutter merchant screens remain outside this PR.
- Legacy `admin_reply` remains temporarily on `customer_feedbacks` for read compatibility until a future cleanup migration drops it.
